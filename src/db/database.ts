import Dexie, { type Table } from 'dexie';
import type {
  BodyMeasurementLog,
  CarbDayType,
  ChatMessage,
  DailyStatusLog,
  FavoriteFood,
  MealLog,
  PhysiquePose,
  SyncMeta,
  UserProfile,
  WeightLog,
  WorkoutLog,
  WorkoutTemplate
} from '../types/models';

export class FitnessLocalDatabase extends Dexie {
  userProfile!: Table<UserProfile, string>;
  mealLogs!: Table<MealLog, string>;
  favoriteFoods!: Table<FavoriteFood, string>;
  workoutLogs!: Table<WorkoutLog, string>;
  weightLogs!: Table<WeightLog, string>;
  dailyStatus!: Table<DailyStatusLog, string>;
  workoutTemplates!: Table<WorkoutTemplate, string>;
  bodyMeasurements!: Table<BodyMeasurementLog, string>;
  chatMessages!: Table<ChatMessage, string>;

  constructor() {
    super('CaliFitLocalDB');
    this.version(1).stores({
      userProfile: 'id, updatedAt, syncStatus',
      mealLogs: 'id, date, updatedAt, syncStatus',
      favoriteFoods: 'id, updatedAt, syncStatus',
      workoutLogs: 'id, date, updatedAt, syncStatus',
      weightLogs: 'id, date, updatedAt, syncStatus',
      chatMessages: 'id, createdAt'
    });
    this.version(2).stores({
      userProfile: 'id, updatedAt, syncStatus',
      mealLogs: 'id, date, updatedAt, syncStatus',
      favoriteFoods: 'id, updatedAt, syncStatus',
      workoutLogs: 'id, date, updatedAt, syncStatus',
      weightLogs: 'id, date, updatedAt, syncStatus',
      dailyStatus: 'id, date, updatedAt, syncStatus',
      chatMessages: 'id, createdAt'
    });
    this.version(3).stores({
      userProfile: 'id, updatedAt, syncStatus',
      mealLogs: 'id, date, updatedAt, syncStatus',
      favoriteFoods: 'id, updatedAt, syncStatus',
      workoutLogs: 'id, date, updatedAt, syncStatus',
      weightLogs: 'id, date, updatedAt, syncStatus',
      dailyStatus: 'id, date, updatedAt, syncStatus',
      workoutTemplates: 'id, updatedAt, syncStatus',
      chatMessages: 'id, createdAt'
    });
    this.version(4).stores({
      userProfile: 'id, updatedAt, syncStatus',
      mealLogs: 'id, date, updatedAt, syncStatus',
      favoriteFoods: 'id, updatedAt, syncStatus',
      workoutLogs: 'id, date, updatedAt, syncStatus',
      weightLogs: 'id, date, updatedAt, syncStatus',
      dailyStatus: 'id, date, updatedAt, syncStatus',
      workoutTemplates: 'id, updatedAt, syncStatus',
      bodyMeasurements: 'id, date, updatedAt, syncStatus',
      chatMessages: 'id, createdAt'
    });
  }
}

export const db = new FitnessLocalDatabase();

function makeMeta(id?: string): SyncMeta {
  return {
    id: id ?? crypto.randomUUID(),
    updatedAt: Date.now(),
    deletedAt: null,
    syncStatus: 'pending'
  };
}

export const profileRepo = {
  async get(): Promise<UserProfile | undefined> {
    return db.userProfile.get('current');
  },
  async save(data: Omit<UserProfile, keyof SyncMeta>): Promise<UserProfile> {
    const existing = await db.userProfile.get('current');
    const record: UserProfile = {
      ...data,
      enableCarbCycle: data.enableCarbCycle ?? existing?.enableCarbCycle,
      enableSupplements: data.enableSupplements ?? existing?.enableSupplements,
      customSupplements: data.customSupplements ?? existing?.customSupplements,
      targetFiberG: data.targetFiberG ?? existing?.targetFiberG,
      activePhase: data.activePhase !== undefined ? data.activePhase : existing?.activePhase,
      coachMemory: data.coachMemory !== undefined ? data.coachMemory : existing?.coachMemory,
      id: 'current',
      updatedAt: Date.now(),
      deletedAt: null,
      syncStatus: 'pending'
    };
    await db.userProfile.put(record);
    return record;
  },
  async patch(
    patch: Partial<Omit<UserProfile, keyof SyncMeta>>
  ): Promise<UserProfile | undefined> {
    const existing = await db.userProfile.get('current');
    if (!existing) return undefined;
    const record: UserProfile = {
      ...existing,
      ...patch,
      id: 'current',
      updatedAt: Date.now(),
      deletedAt: null,
      syncStatus: 'pending'
    };
    await db.userProfile.put(record);
    return record;
  }
};

export const mealRepo = {
  async listByDate(date: string): Promise<MealLog[]> {
    const rows = await db.mealLogs.where('date').equals(date).toArray();
    return rows.filter((r) => r.deletedAt === null).sort((a, b) => a.updatedAt - b.updatedAt);
  },
  async listRange(startDate: string, endDate: string): Promise<MealLog[]> {
    const rows = await db.mealLogs.where('date').between(startDate, endDate, true, true).toArray();
    return rows.filter((r) => r.deletedAt === null);
  },
  async add(data: Omit<MealLog, keyof SyncMeta>): Promise<MealLog> {
    const record: MealLog = { ...data, ...makeMeta() };
    await db.mealLogs.put(record);
    return record;
  },
  async update(id: string, patch: Partial<Omit<MealLog, keyof SyncMeta>>): Promise<void> {
    const existing = await db.mealLogs.get(id);
    if (!existing) return;
    await db.mealLogs.put({
      ...existing,
      ...patch,
      updatedAt: Date.now(),
      syncStatus: 'pending'
    });
  },
  async softDelete(id: string): Promise<void> {
    const existing = await db.mealLogs.get(id);
    if (!existing) return;
    const now = Date.now();
    await db.mealLogs.put({
      ...existing,
      updatedAt: now,
      deletedAt: now,
      syncStatus: 'pending'
    });
  }
};

export const favoriteRepo = {
  async listActive(): Promise<FavoriteFood[]> {
    const rows = await db.favoriteFoods.toArray();
    return rows.filter((r) => r.deletedAt === null).sort((a, b) => b.updatedAt - a.updatedAt);
  },
  async add(data: Omit<FavoriteFood, keyof SyncMeta>): Promise<FavoriteFood> {
    const record: FavoriteFood = { ...data, ...makeMeta() };
    await db.favoriteFoods.put(record);
    return record;
  },
  async softDelete(id: string): Promise<void> {
    const existing = await db.favoriteFoods.get(id);
    if (!existing) return;
    const now = Date.now();
    await db.favoriteFoods.put({
      ...existing,
      updatedAt: now,
      deletedAt: now,
      syncStatus: 'pending'
    });
  }
};

export const workoutRepo = {
  async listByDate(date: string): Promise<WorkoutLog[]> {
    const rows = await db.workoutLogs.where('date').equals(date).toArray();
    return rows.filter((r) => r.deletedAt === null).sort((a, b) => a.updatedAt - b.updatedAt);
  },
  async listRange(startDate: string, endDate: string): Promise<WorkoutLog[]> {
    const rows = await db.workoutLogs.where('date').between(startDate, endDate, true, true).toArray();
    return rows.filter((r) => r.deletedAt === null);
  },
  async listAllActive(): Promise<WorkoutLog[]> {
    const rows = await db.workoutLogs.toArray();
    return rows
      .filter((r) => r.deletedAt === null)
      .sort((a, b) => a.date.localeCompare(b.date) || a.updatedAt - b.updatedAt);
  },
  async add(data: Omit<WorkoutLog, keyof SyncMeta>): Promise<WorkoutLog> {
    const record: WorkoutLog = { ...data, ...makeMeta() };
    await db.workoutLogs.put(record);
    return record;
  },
  async softDelete(id: string): Promise<void> {
    const existing = await db.workoutLogs.get(id);
    if (!existing) return;
    const now = Date.now();
    await db.workoutLogs.put({
      ...existing,
      updatedAt: now,
      deletedAt: now,
      syncStatus: 'pending'
    });
  }
};

export const workoutTemplateRepo = {
  async listActive(): Promise<WorkoutTemplate[]> {
    const rows = await db.workoutTemplates.toArray();
    return rows.filter((r) => r.deletedAt === null).sort((a, b) => b.updatedAt - a.updatedAt);
  },
  async add(data: Omit<WorkoutTemplate, keyof SyncMeta>): Promise<WorkoutTemplate> {
    const record: WorkoutTemplate = { ...data, ...makeMeta() };
    await db.workoutTemplates.put(record);
    return record;
  },
  async softDelete(id: string): Promise<void> {
    const existing = await db.workoutTemplates.get(id);
    if (!existing) return;
    const now = Date.now();
    await db.workoutTemplates.put({
      ...existing,
      updatedAt: now,
      deletedAt: now,
      syncStatus: 'pending'
    });
  }
};

export const weightRepo = {
  async upsertByDate(date: string, weightKg: number, note?: string): Promise<WeightLog> {
    const existing = (await db.weightLogs.where('date').equals(date).toArray()).find(
      (r) => r.deletedAt === null
    );
    const record: WeightLog = {
      id: existing?.id ?? crypto.randomUUID(),
      date,
      weightKg,
      note,
      updatedAt: Date.now(),
      deletedAt: null,
      syncStatus: 'pending'
    };
    await db.weightLogs.put(record);
    return record;
  },
  async listRecent(limitDays = 30): Promise<WeightLog[]> {
    const rows = (await db.weightLogs.toArray()).filter((r) => r.deletedAt === null);
    rows.sort((a, b) => a.date.localeCompare(b.date));
    return rows.slice(-limitDays);
  }
};

export const dailyStatusRepo = {
  async getByDate(date: string): Promise<DailyStatusLog | undefined> {
    const fixedId = `status-${date}`;
    const byId = await db.dailyStatus.get(fixedId);
    if (byId && byId.deletedAt === null) {
      return byId;
    }
    const rows = await db.dailyStatus.where('date').equals(date).toArray();
    return rows.find((r) => r.deletedAt === null);
  },
  async listRange(startDate: string, endDate: string): Promise<DailyStatusLog[]> {
    const rows = await db.dailyStatus
      .where('date')
      .between(startDate, endDate, true, true)
      .toArray();
    return rows
      .filter((r) => r.deletedAt === null)
      .sort((a, b) => a.date.localeCompare(b.date));
  },
  async patchByDate(
    date: string,
    patch: Partial<Omit<DailyStatusLog, keyof SyncMeta | 'date'>>
  ): Promise<DailyStatusLog> {
    const existing = await this.getByDate(date);
    const record: DailyStatusLog = {
      ...existing,
      id: existing?.id ?? `status-${date}`,
      date,
      waterMl: existing?.waterMl ?? 0,
      carbDayType: existing?.carbDayType ?? 'standard',
      ...patch,
      updatedAt: Date.now(),
      deletedAt: null,
      syncStatus: 'pending'
    };
    await db.dailyStatus.put(record);
    return record;
  },
  async addWater(date: string, deltaMl: number): Promise<DailyStatusLog> {
    const existing = await this.getByDate(date);
    const nextWaterMl = Math.max(0, Math.round((existing?.waterMl ?? 0) + deltaMl));
    return this.patchByDate(date, { waterMl: nextWaterMl });
  },
  async setWater(date: string, waterMl: number): Promise<DailyStatusLog> {
    const nextWaterMl = Math.max(0, Math.round(waterMl));
    return this.patchByDate(date, { waterMl: nextWaterMl });
  },
  async setCarbDayType(date: string, carbDayType: CarbDayType): Promise<DailyStatusLog> {
    return this.patchByDate(date, { carbDayType });
  }
};

export const bodyMeasurementRepo = {
  async getByDate(date: string): Promise<BodyMeasurementLog | undefined> {
    const fixedId = `measure-${date}`;
    const byId = await db.bodyMeasurements.get(fixedId);
    if (byId && byId.deletedAt === null) {
      return byId;
    }
    const rows = await db.bodyMeasurements.where('date').equals(date).toArray();
    return rows.find((r) => r.deletedAt === null);
  },
  async listAllActive(): Promise<BodyMeasurementLog[]> {
    const rows = await db.bodyMeasurements.toArray();
    return rows
      .filter((r) => r.deletedAt === null)
      .sort((a, b) => a.date.localeCompare(b.date));
  },
  async upsertByDate(
    date: string,
    data: Omit<BodyMeasurementLog, keyof SyncMeta | 'date'>
  ): Promise<BodyMeasurementLog> {
    const existing = await this.getByDate(date);
    const mergedPhotos =
      data.localPhotos !== undefined
        ? { ...(existing?.localPhotos ?? {}), ...data.localPhotos }
        : existing?.localPhotos;

    const record: BodyMeasurementLog = {
      ...existing,
      ...data,
      localPhotos: mergedPhotos,
      id: existing?.id ?? `measure-${date}`,
      date,
      updatedAt: Date.now(),
      deletedAt: null,
      syncStatus: 'pending'
    };
    await db.bodyMeasurements.put(record);
    return record;
  },
  async removePosePhoto(date: string, pose: PhysiquePose): Promise<void> {
    const existing = await this.getByDate(date);
    if (!existing?.localPhotos?.[pose]) return;
    const nextPhotos = { ...existing.localPhotos };
    delete nextPhotos[pose];
    const hasAny = Object.keys(nextPhotos).length > 0;
    await db.bodyMeasurements.put({
      ...existing,
      localPhotos: hasAny ? nextPhotos : undefined,
      updatedAt: Date.now(),
      syncStatus: 'pending'
    });
  },
  async softDelete(id: string): Promise<void> {
    const existing = await db.bodyMeasurements.get(id);
    if (!existing) return;
    const now = Date.now();
    await db.bodyMeasurements.put({
      ...existing,
      localPhotos: undefined,
      updatedAt: now,
      deletedAt: now,
      syncStatus: 'pending'
    });
  }
};

let lastChatCreatedAt = 0;

export const chatRepo = {
  async listAll(): Promise<ChatMessage[]> {
    return db.chatMessages.orderBy('createdAt').toArray();
  },
  async add(msg: Omit<ChatMessage, 'id' | 'createdAt'>): Promise<ChatMessage> {
    const now = Date.now();
    const createdAt = now > lastChatCreatedAt ? now : lastChatCreatedAt + 1;
    lastChatCreatedAt = createdAt;
    const record: ChatMessage = {
      ...msg,
      id: crypto.randomUUID(),
      createdAt
    };
    await db.chatMessages.put(record);
    return record;
  },
  async clear(): Promise<void> {
    await db.chatMessages.clear();
  }
};
