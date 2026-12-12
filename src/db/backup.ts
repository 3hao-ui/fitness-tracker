import { z } from 'zod';
import { db } from './database';
import type { FavoriteFood, MealLog, UserProfile, WeightLog, WorkoutLog } from '../types/models';

const BackupPayloadSchema = z.object({
  version: z.literal(1),
  exportedAt: z.number(),
  userProfile: z.array(z.record(z.unknown())),
  mealLogs: z.array(z.record(z.unknown())),
  favoriteFoods: z.array(z.record(z.unknown())),
  workoutLogs: z.array(z.record(z.unknown())),
  weightLogs: z.array(z.record(z.unknown()))
});

export async function exportBackupJson(): Promise<string> {
  const payload = {
    version: 1 as const,
    exportedAt: Date.now(),
    userProfile: await db.userProfile.toArray(),
    mealLogs: await db.mealLogs.toArray(),
    favoriteFoods: await db.favoriteFoods.toArray(),
    workoutLogs: await db.workoutLogs.toArray(),
    weightLogs: await db.weightLogs.toArray()
  };
  return JSON.stringify(payload, null, 2);
}

export async function importBackupJson(jsonText: string): Promise<void> {
  const raw = JSON.parse(jsonText);
  const parsed = BackupPayloadSchema.parse(raw);

  await db.transaction(
    'rw',
    [db.userProfile, db.mealLogs, db.favoriteFoods, db.workoutLogs, db.weightLogs],
    async () => {
      if (parsed.userProfile.length > 0) {
        await db.userProfile.bulkPut(parsed.userProfile as unknown as UserProfile[]);
      }
      if (parsed.mealLogs.length > 0) {
        await db.mealLogs.bulkPut(parsed.mealLogs as unknown as MealLog[]);
      }
      if (parsed.favoriteFoods.length > 0) {
        await db.favoriteFoods.bulkPut(parsed.favoriteFoods as unknown as FavoriteFood[]);
      }
      if (parsed.workoutLogs.length > 0) {
        await db.workoutLogs.bulkPut(parsed.workoutLogs as unknown as WorkoutLog[]);
      }
      if (parsed.weightLogs.length > 0) {
        await db.weightLogs.bulkPut(parsed.weightLogs as unknown as WeightLog[]);
      }
    }
  );
}
