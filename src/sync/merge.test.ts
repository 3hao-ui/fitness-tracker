import { describe, expect, it } from 'vitest';
import {
  fromRemoteSyncRow,
  mergeRemoteRecords,
  stripLocalOnlyMealFields,
  toRemoteSyncRow
} from './merge';
import type { BodyMeasurementLog, MealLog, WorkoutLog } from '../types/models';

describe('LWW + Soft-Delete Incremental Merge', () => {
  const baseMeal: MealLog = {
    id: 'meal-1',
    date: '2026-12-13',
    mealType: 'lunch',
    title: '番茄炒蛋',
    portionNote: '1盘',
    calories: 280,
    proteinG: 14,
    carbsG: 12,
    fatG: 18,
    items: [],
    source: 'ai',
    localPhotoDataUrl: 'data:image/jpeg;base64,LOCAL_THUMB',
    updatedAt: 1000,
    deletedAt: null,
    syncStatus: 'synced'
  };

  it('overwrites local record when remote updatedAt is newer, preserving localPhotoDataUrl and setting syncStatus synced', () => {
    const remote: MealLog = {
      ...baseMeal,
      calories: 320,
      localPhotoDataUrl: undefined,
      updatedAt: 2000,
      syncStatus: 'pending'
    };
    const merged = mergeRemoteRecords([baseMeal], [remote]);
    expect(merged.toUpsert).toHaveLength(1);
    expect(merged.toUpsert[0].calories).toBe(320);
    expect(merged.toUpsert[0].localPhotoDataUrl).toBe('data:image/jpeg;base64,LOCAL_THUMB');
    expect(merged.toUpsert[0].syncStatus).toBe('synced');
    expect(merged.maxUpdatedAt).toBe(2000);
  });

  it('inserts brand-new remote records not present locally with syncStatus synced', () => {
    const remoteNew: MealLog = {
      ...baseMeal,
      id: 'meal-2',
      localPhotoDataUrl: undefined,
      updatedAt: 1500,
      syncStatus: 'pending'
    };
    const merged = mergeRemoteRecords([baseMeal], [remoteNew]);
    expect(merged.toUpsert).toHaveLength(1);
    expect(merged.toUpsert[0].id).toBe('meal-2');
    expect(merged.toUpsert[0].syncStatus).toBe('synced');
    expect(merged.maxUpdatedAt).toBe(1500);
  });

  it('keeps local pending edit untouched when local updatedAt >= remote updatedAt', () => {
    const newerLocal: MealLog = {
      ...baseMeal,
      calories: 350,
      updatedAt: 3000,
      syncStatus: 'pending'
    };
    const staleRemote: MealLog = { ...baseMeal, calories: 290, updatedAt: 2000 };
    const equalRemote: MealLog = { ...baseMeal, calories: 310, updatedAt: 3000 };

    const mergedStale = mergeRemoteRecords([newerLocal], [staleRemote]);
    expect(mergedStale.toUpsert).toHaveLength(0);
    expect(mergedStale.maxUpdatedAt).toBe(2000);

    const mergedEqual = mergeRemoteRecords([newerLocal], [equalRemote]);
    expect(mergedEqual.toUpsert).toHaveLength(0);
    expect(mergedEqual.maxUpdatedAt).toBe(3000);
  });

  it('propagates remote soft deletion when remote is newer so deleted items never resurrect', () => {
    const remoteDeleted: MealLog = { ...baseMeal, updatedAt: 2500, deletedAt: 2500 };
    const merged = mergeRemoteRecords([baseMeal], [remoteDeleted]);
    expect(merged.toUpsert).toHaveLength(1);
    expect(merged.toUpsert[0].deletedAt).toBe(2500);
    expect(merged.toUpsert[0].syncStatus).toBe('synced');
  });

  it('tracks maxUpdatedAt across all remote records including skipped ones', () => {
    const localNewer: MealLog = { ...baseMeal, id: 'meal-a', updatedAt: 5000, syncStatus: 'pending' };
    const remoteSkipped: MealLog = { ...baseMeal, id: 'meal-a', updatedAt: 4500 };
    const remoteInserted: MealLog = { ...baseMeal, id: 'meal-b', updatedAt: 2200 };

    const merged = mergeRemoteRecords([localNewer], [remoteSkipped, remoteInserted]);
    expect(merged.toUpsert).toHaveLength(1);
    expect(merged.toUpsert[0].id).toBe('meal-b');
    expect(merged.maxUpdatedAt).toBe(4500);
  });

  it('stripLocalOnlyMealFields removes localPhotoDataUrl and syncStatus from row and payload', () => {
    const row = stripLocalOnlyMealFields(baseMeal, 'user-uuid-1');
    expect(row.id).toBe('meal-1');
    expect(row.user_id).toBe('user-uuid-1');
    expect(row.updated_at).toBe(1000);
    expect(row.deleted_at).toBeNull();
    expect('localPhotoDataUrl' in row).toBe(false);
    expect('syncStatus' in row).toBe(false);
    expect('localPhotoDataUrl' in row.payload).toBe(false);
    expect('syncStatus' in row.payload).toBe(false);
    expect(row.payload.title).toBe('番茄炒蛋');
    expect(row.payload.calories).toBe(280);
  });

  it('toRemoteSyncRow strips syncStatus and localPhotoDataUrl for any SyncMeta entity', () => {
    const workout: WorkoutLog = {
      id: 'workout-1',
      date: '2026-12-13',
      category: 'strength',
      title: '卧推训练',
      durationMinutes: 45,
      metValue: 5,
      caloriesBurned: 260,
      isManualCalories: false,
      totalVolumeKg: 2400,
      exercises: [{ name: '杠铃卧推', sets: [{ weightKg: 60, reps: 10 }] }],
      updatedAt: 4000,
      deletedAt: null,
      syncStatus: 'pending'
    };

    const workoutRow = toRemoteSyncRow(workout, 'user-uuid-2');
    expect(workoutRow.id).toBe('workout-1');
    expect(workoutRow.user_id).toBe('user-uuid-2');
    expect(workoutRow.updated_at).toBe(4000);
    expect(workoutRow.deleted_at).toBeNull();
    expect('syncStatus' in workoutRow.payload).toBe(false);
    expect(workoutRow.payload.title).toBe('卧推训练');

    const mealRow = toRemoteSyncRow(baseMeal, 'user-uuid-2');
    expect('syncStatus' in mealRow.payload).toBe(false);
    expect('localPhotoDataUrl' in mealRow.payload).toBe(false);
  });

  it('fromRemoteSyncRow reconstructs a synced local entity and coerces bigint timestamps', () => {
    const row = stripLocalOnlyMealFields(baseMeal, 'user-uuid-1');
    const restored = fromRemoteSyncRow<MealLog>({
      ...row,
      updated_at: '202612130000' as unknown as number,
      deleted_at: null,
      payload: row.payload as unknown as Record<string, unknown>
    });
    expect(restored.id).toBe('meal-1');
    expect(restored.updatedAt).toBe(202612130000);
    expect(restored.deletedAt).toBeNull();
    expect(restored.syncStatus).toBe('synced');
    expect(restored.title).toBe('番茄炒蛋');
  });

  it('strips localPhotos from BodyMeasurementLog on cloud push and preserves localPhotos on remote pull', () => {
    const localMeasurement: BodyMeasurementLog = {
      id: 'measure-2026-12-13',
      date: '2026-12-13',
      waistCm: 78,
      neckCm: 38,
      bodyFatPercent: 10.6,
      localPhotos: { front: 'data:image/jpeg;base64,PRIVATE_FRONT_PHOTO' },
      updatedAt: 1000,
      deletedAt: null,
      syncStatus: 'pending'
    };

    const remoteRow = toRemoteSyncRow(localMeasurement, 'user-uuid-3');
    expect('localPhotos' in remoteRow.payload).toBe(false);
    expect(remoteRow.payload.waistCm).toBe(78);

    const newerRemote: BodyMeasurementLog = {
      ...localMeasurement,
      waistCm: 77.5,
      localPhotos: undefined,
      updatedAt: 2000,
      syncStatus: 'synced'
    };
    const merged = mergeRemoteRecords([localMeasurement], [newerRemote]);
    expect(merged.toUpsert).toHaveLength(1);
    expect(merged.toUpsert[0].waistCm).toBe(77.5);
    expect(merged.toUpsert[0].localPhotos?.front).toBe('data:image/jpeg;base64,PRIVATE_FRONT_PHOTO');
  });
});
