import type { MealLog, SyncMeta } from '../types/models';

export interface RemoteSyncRow<TPayload = Record<string, unknown>> {
  id: string;
  user_id: string;
  updated_at: number;
  deleted_at: number | null;
  payload: TPayload;
}

export function mergeRemoteRecords<T extends SyncMeta>(
  localRecords: T[],
  remoteRecords: T[]
): { toUpsert: T[]; maxUpdatedAt: number } {
  const localMap = new Map(localRecords.map((record) => [record.id, record]));
  const toUpsert: T[] = [];
  let maxUpdatedAt = 0;

  for (const remote of remoteRecords) {
    if (remote.updatedAt > maxUpdatedAt) {
      maxUpdatedAt = remote.updatedAt;
    }

    const local = localMap.get(remote.id);
    if (!local || remote.updatedAt > local.updatedAt) {
      const localPhoto =
        local && 'localPhotoDataUrl' in local
          ? (local as unknown as Partial<MealLog>).localPhotoDataUrl
          : undefined;
      const localPhotos =
        local && 'localPhotos' in local
          ? (local as unknown as { localPhotos?: Record<string, string> }).localPhotos
          : undefined;

      const preservedThumb =
        typeof localPhoto === 'string' ? { localPhotoDataUrl: localPhoto } : {};
      const preservedPhotos =
        localPhotos && typeof localPhotos === 'object' ? { localPhotos } : {};

      toUpsert.push({
        ...remote,
        ...preservedThumb,
        ...preservedPhotos,
        syncStatus: 'synced'
      });
    }
  }

  return { toUpsert, maxUpdatedAt };
}

export function toRemoteSyncRow<T extends SyncMeta>(
  record: T,
  userId: string
): RemoteSyncRow<Omit<T, 'syncStatus' | 'localPhotoDataUrl' | 'localPhotos'>> {
  const clean: Record<string, unknown> = { ...(record as unknown as Record<string, unknown>) };
  delete clean.syncStatus;
  delete clean.localPhotoDataUrl;
  delete clean.localPhotos;

  return {
    id: record.id,
    user_id: userId,
    updated_at: record.updatedAt,
    deleted_at: record.deletedAt,
    payload: clean as Omit<T, 'syncStatus' | 'localPhotoDataUrl' | 'localPhotos'>
  };
}

export function stripLocalOnlyMealFields(
  meal: MealLog,
  userId: string
): RemoteSyncRow<Omit<MealLog, 'localPhotoDataUrl' | 'syncStatus'>> {
  return toRemoteSyncRow(meal, userId);
}

export function fromRemoteSyncRow<T extends SyncMeta>(
  row: RemoteSyncRow<Record<string, unknown>>
): T {
  const deletedAt =
    row.deleted_at === null || row.deleted_at === undefined ? null : Number(row.deleted_at);

  return {
    ...(row.payload as Record<string, unknown>),
    id: row.id,
    updatedAt: Number(row.updated_at),
    deletedAt,
    syncStatus: 'synced'
  } as T;
}
