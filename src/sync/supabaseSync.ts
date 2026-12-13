import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import type { Table } from 'dexie';
import schemaSql from '../../supabase/schema.sql?raw';
import { db } from '../db/database';
import { useSettingsStore } from '../settings/settingsStore';
import type { SupabaseSyncConfig, SyncMeta } from '../types/models';
import {
  fromRemoteSyncRow,
  mergeRemoteRecords,
  toRemoteSyncRow,
  type RemoteSyncRow
} from './merge';

export const SUPABASE_SCHEMA_SQL: string = schemaSql;

export interface SyncResult {
  pushed: number;
  pulled: number;
  syncedAt: number;
}

let cachedClient: SupabaseClient | null = null;
let cachedConfigKey = '';

export function isSyncConfigured(
  config: Pick<SupabaseSyncConfig, 'supabaseUrl' | 'supabaseAnonKey'>
): boolean {
  const url = config.supabaseUrl.trim();
  const key = config.supabaseAnonKey.trim();
  if (!url || !key) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function getSyncClient(
  config: Pick<SupabaseSyncConfig, 'supabaseUrl' | 'supabaseAnonKey'> = useSettingsStore.getState()
    .settings.sync
): SupabaseClient | null {
  if (!isSyncConfigured(config)) {
    return null;
  }

  const url = config.supabaseUrl.trim();
  const anonKey = config.supabaseAnonKey.trim();
  const nextKey = `${url}::${anonKey}`;

  if (cachedClient && cachedConfigKey === nextKey) {
    return cachedClient;
  }

  cachedClient = createClient(url, anonKey);
  cachedConfigKey = nextKey;
  return cachedClient;
}

function requireSyncClient(): SupabaseClient {
  const client = getSyncClient();
  if (!client) {
    throw new Error('请先在设置中填写有效的 Supabase URL 和 Anon Key');
  }
  return client;
}

export async function getCurrentSyncUser(): Promise<User | null> {
  const client = getSyncClient();
  if (!client) return null;

  const { data, error } = await client.auth.getSession();
  if (error) return null;
  return data.session?.user ?? null;
}

export async function signInWithEmail(email: string, password: string): Promise<User> {
  const client = requireSyncClient();
  const { data, error } = await client.auth.signInWithPassword({
    email: email.trim(),
    password
  });
  if (error) {
    throw new Error(error.message);
  }
  if (!data.user) {
    throw new Error('登录失败，未返回用户信息');
  }
  return data.user;
}

export async function signUpWithEmail(
  email: string,
  password: string
): Promise<{ user: User | null; needsEmailConfirmation: boolean }> {
  const client = requireSyncClient();
  const { data, error } = await client.auth.signUp({
    email: email.trim(),
    password
  });
  if (error) {
    throw new Error(error.message);
  }
  return {
    user: data.user,
    needsEmailConfirmation: Boolean(data.user && !data.session)
  };
}

export async function signOutSync(): Promise<void> {
  const client = getSyncClient();
  if (!client) return;
  const { error } = await client.auth.signOut();
  if (error) {
    throw new Error(error.message);
  }
}

function isMissingRemoteTableError(error: { code?: string; message?: string }): boolean {
  const code = error.code ?? '';
  const message = error.message ?? '';
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    /42P01|Could not find the table|relation .* does not exist/i.test(message)
  );
}

async function syncSingleTable<T extends SyncMeta>(
  client: SupabaseClient,
  userId: string,
  remoteTableName: string,
  localTable: Table<T, string>,
  lastPulledAt: number,
  options?: { ignoreMissingTable?: boolean }
): Promise<{ pushed: number; pulled: number; maxUpdatedAt: number }> {
  let pushed = 0;
  let pulled = 0;
  let maxUpdatedAt = lastPulledAt;

  // 1. Push all local pending mutations
  const pendingRows = await localTable.where('syncStatus').equals('pending').toArray();
  if (pendingRows.length > 0) {
    const payloadRows = pendingRows.map((record) => toRemoteSyncRow(record, userId));
    const { error: pushError } = await client
      .from(remoteTableName)
      .upsert(payloadRows, { onConflict: 'user_id,id' });

    if (pushError) {
      if (options?.ignoreMissingTable && isMissingRemoteTableError(pushError)) {
        return { pushed: 0, pulled: 0, maxUpdatedAt };
      }
      throw new Error(`上传 ${remoteTableName} 失败: ${pushError.message}`);
    }

    await db.transaction('rw', localTable, async () => {
      const currentRows = await localTable.bulkGet(pendingRows.map((row) => row.id));
      const toMarkSynced: T[] = [];
      for (let i = 0; i < pendingRows.length; i += 1) {
        const pushedRow = pendingRows[i];
        const current = currentRows[i];
        if (current && current.updatedAt === pushedRow.updatedAt) {
          toMarkSynced.push({ ...current, syncStatus: 'synced' });
        }
      }
      if (toMarkSynced.length > 0) {
        await localTable.bulkPut(toMarkSynced);
      }
    });

    pushed = pendingRows.length;
  }

  // 2. Pull remote changes newer than lastPulledAt
  const { data: remoteData, error: pullError } = await client
    .from(remoteTableName)
    .select('id, user_id, updated_at, deleted_at, payload')
    .eq('user_id', userId)
    .gt('updated_at', lastPulledAt)
    .order('updated_at', { ascending: true });

  if (pullError) {
    if (options?.ignoreMissingTable && isMissingRemoteTableError(pullError)) {
      return { pushed, pulled: 0, maxUpdatedAt };
    }
    throw new Error(`拉取 ${remoteTableName} 失败: ${pullError.message}`);
  }

  const rawRows = (remoteData ?? []) as RemoteSyncRow<Record<string, unknown>>[];
  if (rawRows.length > 0) {
    const remoteRecords = rawRows.map((row) => fromRemoteSyncRow<T>(row));
    const existingRaw = await localTable.bulkGet(remoteRecords.map((record) => record.id));
    const existingLocals = existingRaw.filter((row): row is T => row !== undefined);

    const merged = mergeRemoteRecords(existingLocals, remoteRecords);
    if (merged.toUpsert.length > 0) {
      await localTable.bulkPut(merged.toUpsert);
      pulled = merged.toUpsert.length;
    }
    if (merged.maxUpdatedAt > maxUpdatedAt) {
      maxUpdatedAt = merged.maxUpdatedAt;
    }
  }

  return { pushed, pulled, maxUpdatedAt };
}

export async function syncAllTables(): Promise<SyncResult> {
  const client = requireSyncClient();
  const { data: userData, error: userError } = await client.auth.getUser();
  if (userError || !userData.user) {
    throw new Error('请先登录云端同步账号后再执行同步');
  }

  const userId = userData.user.id;
  const { lastPulledAt } = useSettingsStore.getState().settings.sync;

  const tables: Array<{
    remoteName: string;
    localTable: Table<SyncMeta, string>;
    ignoreMissingTable?: boolean;
  }> = [
    { remoteName: 'user_profiles', localTable: db.userProfile as unknown as Table<SyncMeta, string> },
    { remoteName: 'meal_logs', localTable: db.mealLogs as unknown as Table<SyncMeta, string> },
    {
      remoteName: 'favorite_foods',
      localTable: db.favoriteFoods as unknown as Table<SyncMeta, string>
    },
    { remoteName: 'workout_logs', localTable: db.workoutLogs as unknown as Table<SyncMeta, string> },
    { remoteName: 'weight_logs', localTable: db.weightLogs as unknown as Table<SyncMeta, string> },
    {
      remoteName: 'daily_status',
      localTable: db.dailyStatus as unknown as Table<SyncMeta, string>,
      ignoreMissingTable: true
    },
    {
      remoteName: 'workout_templates',
      localTable: db.workoutTemplates as unknown as Table<SyncMeta, string>,
      ignoreMissingTable: true
    },
    {
      remoteName: 'body_measurements',
      localTable: db.bodyMeasurements as unknown as Table<SyncMeta, string>,
      ignoreMissingTable: true
    }
  ];

  let totalPushed = 0;
  let totalPulled = 0;
  let nextLastPulledAt = lastPulledAt;

  for (const { remoteName, localTable, ignoreMissingTable } of tables) {
    const result = await syncSingleTable(client, userId, remoteName, localTable, lastPulledAt, {
      ignoreMissingTable
    });
    totalPushed += result.pushed;
    totalPulled += result.pulled;
    if (result.maxUpdatedAt > nextLastPulledAt) {
      nextLastPulledAt = result.maxUpdatedAt;
    }
  }

  if (nextLastPulledAt > lastPulledAt) {
    useSettingsStore.getState().updateSyncConfig({ lastPulledAt: nextLastPulledAt });
  }

  return {
    pushed: totalPushed,
    pulled: totalPulled,
    syncedAt: Date.now()
  };
}
