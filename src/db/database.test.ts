import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  bodyMeasurementRepo,
  chatRepo,
  dailyStatusRepo,
  db,
  favoriteRepo,
  mealRepo,
  profileRepo,
  weightRepo,
  workoutRepo,
  workoutTemplateRepo
} from './database';
import { exportBackupJson, importBackupJson } from './backup';
import { calculateRecommendedGoals } from '../domain/metabolism';

describe('Local-First Dexie Database & JSON Backup', () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
  });

  it('saves and retrieves user profile with fixed id current, pending sync, and null deletedAt', async () => {
    expect(await profileRepo.get()).toBeUndefined();

    const goals = calculateRecommendedGoals({
      gender: 'male',
      age: 26,
      heightCm: 178,
      weightKg: 75,
      activityLevel: 'light',
      goalType: 'fat_loss'
    });

    const saved = await profileRepo.save({
      gender: 'male',
      age: 26,
      heightCm: 178,
      weightKg: 75,
      activityLevel: 'light',
      goalType: 'fat_loss',
      targetCalories: goals.targetCalories,
      targetProteinG: goals.targetProteinG,
      targetCarbsG: goals.targetCarbsG,
      targetFatG: goals.targetFatG,
      includeWorkoutInBudget: true
    });

    const fetched = await profileRepo.get();
    expect(saved.id).toBe('current');
    expect(fetched?.id).toBe('current');
    expect(fetched?.syncStatus).toBe('pending');
    expect(fetched?.deletedAt).toBeNull();
    expect(fetched?.targetCalories).toBe(goals.targetCalories);

    await profileRepo.save({
      ...saved,
      weightKg: 73.5,
      includeWorkoutInBudget: false
    });
    const updated = await profileRepo.get();
    expect(updated?.id).toBe('current');
    expect(updated?.weightKg).toBe(73.5);
    expect(updated?.includeWorkoutInBudget).toBe(false);
    expect(await db.userProfile.count()).toBe(1);
  });

  it('adds, lists by date, updates, and soft-deletes meal logs', async () => {
    const meal = await mealRepo.add({
      date: '2026-12-13',
      mealType: 'breakfast',
      title: '两个水煮蛋',
      portionNote: '110g',
      calories: 158,
      proteinG: 14,
      carbsG: 1.2,
      fatG: 10.6,
      items: [],
      source: 'preset'
    });

    const list = await mealRepo.listByDate('2026-12-13');
    expect(list).toHaveLength(1);
    expect(list[0].id).toBe(meal.id);

    await mealRepo.update(meal.id, {
      title: '三个水煮蛋',
      calories: 237,
      proteinG: 21
    });
    const afterUpdate = await mealRepo.listByDate('2026-12-13');
    expect(afterUpdate[0].title).toBe('三个水煮蛋');
    expect(afterUpdate[0].calories).toBe(237);
    expect(afterUpdate[0].syncStatus).toBe('pending');

    await mealRepo.softDelete(meal.id);
    expect(await mealRepo.listByDate('2026-12-13')).toHaveLength(0);

    const raw = await db.mealLogs.get(meal.id);
    expect(raw?.deletedAt).not.toBeNull();
    expect(raw?.syncStatus).toBe('pending');
  });

  it('adds, lists active, and soft-deletes favorite foods', async () => {
    const fav1 = await favoriteRepo.add({
      name: '香煎鸡胸肉',
      defaultPortionDesc: '150g',
      calories: 210,
      proteinG: 39,
      carbsG: 0,
      fatG: 4.5
    });
    const fav2 = await favoriteRepo.add({
      name: '杂粮饭',
      defaultPortionDesc: '1小碗 150g',
      calories: 180,
      proteinG: 4.2,
      carbsG: 38,
      fatG: 0.8
    });

    const active = await favoriteRepo.listActive();
    expect(active).toHaveLength(2);
    expect(active.map((f) => f.id)).toContain(fav1.id);
    expect(active.map((f) => f.id)).toContain(fav2.id);

    await favoriteRepo.softDelete(fav1.id);
    const remaining = await favoriteRepo.listActive();
    expect(remaining).toHaveLength(1);
    expect(remaining[0].id).toBe(fav2.id);

    const rawDeleted = await db.favoriteFoods.get(fav1.id);
    expect(rawDeleted?.deletedAt).not.toBeNull();
    expect(rawDeleted?.syncStatus).toBe('pending');
  });

  it('adds, lists by date and range, and soft-deletes workout logs', async () => {
    const w1 = await workoutRepo.add({
      date: '2026-12-10',
      category: 'cardio',
      title: '慢跑',
      durationMinutes: 30,
      metValue: 8,
      caloriesBurned: 300,
      isManualCalories: false,
      totalVolumeKg: 0,
      exercises: []
    });
    const w2 = await workoutRepo.add({
      date: '2026-12-13',
      category: 'strength',
      title: '推胸日',
      durationMinutes: 45,
      metValue: 5.5,
      caloriesBurned: 310,
      isManualCalories: false,
      totalVolumeKg: 2400,
      exercises: [
        {
          name: '杠铃卧推',
          muscleGroup: '胸',
          sets: [
            { weightKg: 60, reps: 10 },
            { weightKg: 60, reps: 10 }
          ]
        }
      ]
    });

    expect(await workoutRepo.listByDate('2026-12-13')).toHaveLength(1);
    expect((await workoutRepo.listByDate('2026-12-13'))[0].id).toBe(w2.id);

    const range = await workoutRepo.listRange('2026-12-10', '2026-12-13');
    expect(range).toHaveLength(2);

    await workoutRepo.softDelete(w1.id);
    expect(await workoutRepo.listByDate('2026-12-10')).toHaveLength(0);
    expect(await workoutRepo.listRange('2026-12-10', '2026-12-13')).toHaveLength(1);

    const rawDeleted = await db.workoutLogs.get(w1.id);
    expect(rawDeleted?.deletedAt).not.toBeNull();
    expect(rawDeleted?.syncStatus).toBe('pending');
  });

  it('upserts weight log by date preserving id and lists recent entries sorted by date', async () => {
    const first = await weightRepo.upsertByDate('2026-12-13', 75.2, '晨起');
    const updated = await weightRepo.upsertByDate('2026-12-13', 74.8, '复称');
    expect(updated.id).toBe(first.id);
    expect(updated.weightKg).toBe(74.8);
    expect(updated.note).toBe('复称');
    expect(await db.weightLogs.count()).toBe(1);

    await weightRepo.upsertByDate('2026-12-11', 75.6);
    await weightRepo.upsertByDate('2026-12-12', 75.4);
    await weightRepo.upsertByDate('2026-12-14', 74.5);

    const recentTwo = await weightRepo.listRecent(2);
    expect(recentTwo).toHaveLength(2);
    expect(recentTwo.map((r) => r.date)).toEqual(['2026-12-13', '2026-12-14']);
  });

  it('adds, lists in chronological order, and clears chat messages', async () => {
    const m1 = await chatRepo.add({ role: 'user', content: '今天蛋白质够吗？' });
    const m2 = await chatRepo.add({ role: 'assistant', content: '还差约 30g 蛋白质。' });

    const all = await chatRepo.listAll();
    expect(all).toHaveLength(2);
    expect(all.map((m) => m.id)).toEqual([m1.id, m2.id]);

    await chatRepo.clear();
    expect(await chatRepo.listAll()).toHaveLength(0);
  });

  it('exports full database to JSON, restores cleanly after wipe, and rejects invalid backups', async () => {
    await profileRepo.save({
      gender: 'female',
      age: 28,
      heightCm: 165,
      weightKg: 58,
      activityLevel: 'moderate',
      goalType: 'maintain',
      targetCalories: 1950,
      targetProteinG: 110,
      targetCarbsG: 230,
      targetFatG: 62,
      includeWorkoutInBudget: true
    });
    await favoriteRepo.add({
      name: '无糖酸奶',
      defaultPortionDesc: '200g',
      calories: 120,
      proteinG: 10,
      carbsG: 8,
      fatG: 5
    });
    await weightRepo.upsertByDate('2026-12-13', 74.6, '晨起空腹');
    await workoutRepo.add({
      date: '2026-12-13',
      category: 'cardio',
      title: '跳绳',
      durationMinutes: 20,
      metValue: 10.5,
      caloriesBurned: 261,
      isManualCalories: false,
      totalVolumeKg: 0,
      exercises: []
    });

    const json = await exportBackupJson();
    await db.delete();
    await db.open();
    expect(await profileRepo.get()).toBeUndefined();
    expect(await weightRepo.listRecent(7)).toHaveLength(0);

    await importBackupJson(json);
    expect((await profileRepo.get())?.targetCalories).toBe(1950);
    expect(await favoriteRepo.listActive()).toHaveLength(1);
    expect(await workoutRepo.listByDate('2026-12-13')).toHaveLength(1);
    const weights = await weightRepo.listRecent(7);
    expect(weights).toHaveLength(1);
    expect(weights[0].weightKg).toBe(74.6);

    await expect(importBackupJson('not valid json')).rejects.toThrow();
    await expect(
      importBackupJson(
        JSON.stringify({
          version: 99,
          exportedAt: Date.now(),
          userProfile: [],
          mealLogs: [],
          favoriteFoods: [],
          workoutLogs: [],
          weightLogs: []
        })
      )
    ).rejects.toThrow();
  });

  it('tracks daily water and carb day type via dailyStatusRepo and preserves them in backups with v1 backward compatibility', async () => {
    expect(await dailyStatusRepo.getByDate('2026-12-13')).toBeUndefined();

    const s1 = await dailyStatusRepo.addWater('2026-12-13', 500);
    expect(s1.id).toBe('status-2026-12-13');
    expect(s1.waterMl).toBe(500);
    expect(s1.carbDayType).toBe('standard');
    expect(s1.syncStatus).toBe('pending');
    expect(s1.deletedAt).toBeNull();

    const s2 = await dailyStatusRepo.addWater('2026-12-13', 350);
    expect(s2.waterMl).toBe(850);

    // Clamps water >= 0 on negative delta
    const s3 = await dailyStatusRepo.addWater('2026-12-13', -2000);
    expect(s3.waterMl).toBe(0);

    const s4 = await dailyStatusRepo.setWater('2026-12-13', 2400);
    expect(s4.waterMl).toBe(2400);

    const s5 = await dailyStatusRepo.setCarbDayType('2026-12-13', 'high');
    expect(s5.carbDayType).toBe('high');
    expect(s5.waterMl).toBe(2400); // preserves water

    const backupJson = await exportBackupJson();
    await db.delete();
    await db.open();
    expect(await dailyStatusRepo.getByDate('2026-12-13')).toBeUndefined();

    await importBackupJson(backupJson);
    const restored = await dailyStatusRepo.getByDate('2026-12-13');
    expect(restored?.waterMl).toBe(2400);
    expect(restored?.carbDayType).toBe('high');

    // Backward compatibility: importing a v1 JSON without dailyStatus succeeds cleanly
    await db.delete();
    await db.open();
    const legacyV1Json = JSON.stringify({
      version: 1,
      exportedAt: Date.now(),
      userProfile: [],
      mealLogs: [],
      favoriteFoods: [],
      workoutLogs: [],
      weightLogs: [
        {
          id: 'w-legacy',
          date: '2026-12-12',
          weightKg: 74.2,
          updatedAt: 1000,
          deletedAt: null,
          syncStatus: 'synced'
        }
      ]
    });
    await importBackupJson(legacyV1Json);
    expect((await weightRepo.listRecent(5))[0]?.weightKg).toBe(74.2);
    expect(await db.dailyStatus.count()).toBe(0);
    expect(await db.workoutTemplates.count()).toBe(0);
  });

  it('stores, soft-deletes, lists all active workouts, and backs up custom workout templates', async () => {
    const tpl = await workoutTemplateRepo.add({
      name: '我的高频推胸模板',
      splitTag: '我的自定义',
      defaultDurationMinutes: 50,
      exercises: [
        {
          name: '平板杠铃卧推',
          muscleGroup: '胸部',
          defaultSets: 4,
          defaultWeightKg: 65,
          defaultReps: 8
        }
      ]
    });

    const active = await workoutTemplateRepo.listActive();
    expect(active).toHaveLength(1);
    expect(active[0].id).toBe(tpl.id);

    const backupJson = await exportBackupJson();
    await db.delete();
    await db.open();
    expect(await workoutTemplateRepo.listActive()).toHaveLength(0);

    await importBackupJson(backupJson);
    const restored = await workoutTemplateRepo.listActive();
    expect(restored).toHaveLength(1);
    expect(restored[0].name).toBe('我的高频推胸模板');

    await workoutTemplateRepo.softDelete(tpl.id);
    expect(await workoutTemplateRepo.listActive()).toHaveLength(0);

    // listAllActive returns chronological active workouts only
    await workoutRepo.add({
      date: '2026-12-12',
      category: 'strength',
      title: '较晚',
      durationMinutes: 45,
      metValue: 4.8,
      caloriesBurned: 260,
      isManualCalories: false,
      totalVolumeKg: 2000,
      exercises: []
    });
    const early = await workoutRepo.add({
      date: '2026-12-10',
      category: 'strength',
      title: '较早',
      durationMinutes: 45,
      metValue: 4.8,
      caloriesBurned: 260,
      isManualCalories: false,
      totalVolumeKg: 1800,
      exercises: []
    });
    const allActive = await workoutRepo.listAllActive();
    expect(allActive.map((w) => w.id)[0]).toBe(early.id);
    expect(allActive).toHaveLength(2);
  });

  it('preserves sleep/supplement fields across water/carb updates and supports profileRepo.patch', async () => {
    await profileRepo.save({
      gender: 'male',
      age: 26,
      heightCm: 178,
      weightKg: 75,
      activityLevel: 'moderate',
      goalType: 'fat_loss',
      targetCalories: 2000,
      targetProteinG: 140,
      targetCarbsG: 220,
      targetFatG: 60,
      includeWorkoutInBudget: true,
      enableSupplements: true,
      customSupplements: ['鱼油']
    });

    await profileRepo.patch({ targetCalories: 1920 });
    const patched = await profileRepo.get();
    expect(patched?.targetCalories).toBe(1920);
    expect(patched?.enableSupplements).toBe(true);
    expect(patched?.customSupplements).toEqual(['鱼油']);

    await dailyStatusRepo.patchByDate('2026-12-13', {
      sleepHours: 5.5,
      readiness: 'fatigued',
      creatineTaken: true,
      caffeineMg: 150,
      checkedSupplements: ['鱼油']
    });
    await dailyStatusRepo.addWater('2026-12-13', 500);
    await dailyStatusRepo.setCarbDayType('2026-12-13', 'high');

    const status = await dailyStatusRepo.getByDate('2026-12-13');
    expect(status?.waterMl).toBe(500);
    expect(status?.carbDayType).toBe('high');
    expect(status?.sleepHours).toBe(5.5);
    expect(status?.readiness).toBe('fatigued');
    expect(status?.creatineTaken).toBe(true);
    expect(status?.caffeineMg).toBe(150);
    expect(status?.checkedSupplements).toEqual(['鱼油']);

    const range = await dailyStatusRepo.listRange('2026-12-10', '2026-12-13');
    expect(range).toHaveLength(1);
  });

  it('upserts, backs up, removes pose photo, and soft-deletes bodyMeasurementRepo entries', async () => {
    const saved = await bodyMeasurementRepo.upsertByDate('2026-12-13', {
      weightKg: 74.5,
      waistCm: 78,
      neckCm: 38,
      bodyFatPercent: 10.6,
      leanMassKg: 66.6,
      ffmi: 21.0,
      normalizedFfmi: 21.1,
      localPhotos: { front: 'data:image/jpeg;base64,FRONT_1' }
    });
    expect(saved.id).toBe('measure-2026-12-13');

    // Updating measurements without passing localPhotos preserves existing localPhotos
    const updated = await bodyMeasurementRepo.upsertByDate('2026-12-13', {
      weightKg: 74.2,
      waistCm: 77.5,
      neckCm: 38
    });
    expect(updated.localPhotos?.front).toBe('data:image/jpeg;base64,FRONT_1');

    const backupJson = await exportBackupJson();
    await db.delete();
    await db.open();
    await importBackupJson(backupJson);

    const restored = await bodyMeasurementRepo.getByDate('2026-12-13');
    expect(restored?.waistCm).toBe(77.5);
    expect(restored?.localPhotos?.front).toBe('data:image/jpeg;base64,FRONT_1');

    await bodyMeasurementRepo.removePosePhoto('2026-12-13', 'front');
    expect((await bodyMeasurementRepo.getByDate('2026-12-13'))?.localPhotos).toBeUndefined();

    await bodyMeasurementRepo.softDelete(saved.id);
    expect(await bodyMeasurementRepo.listAllActive()).toHaveLength(0);
  });

  it('preserves activePhase and coachMemory on profileRepo.save and allows clearing activePhase with null', async () => {
    await profileRepo.save({
      gender: 'male',
      age: 26,
      heightCm: 178,
      weightKg: 75,
      activityLevel: 'moderate',
      goalType: 'fat_loss',
      targetCalories: 1950,
      targetProteinG: 145,
      targetCarbsG: 205,
      targetFatG: 58,
      includeWorkoutInBudget: true,
      activePhase: {
        type: 'cut',
        title: '12周腹肌刷脂期',
        startDate: '2026-12-01',
        durationWeeks: 12,
        startWeightKg: 75,
        targetWeightKg: 70,
        targetBodyFatPercent: 12
      },
      coachMemory: {
        injuries: '左肩微痛',
        equipment: '商业健身房',
        dietPreferences: '乳糖不耐受'
      }
    });

    // Save body profile without activePhase / coachMemory (like SettingsPanel or Dashboard quick weight)
    await profileRepo.save({
      gender: 'male',
      age: 26,
      heightCm: 178,
      weightKg: 74.2,
      activityLevel: 'moderate',
      goalType: 'fat_loss',
      targetCalories: 1950,
      targetProteinG: 145,
      targetCarbsG: 205,
      targetFatG: 58,
      includeWorkoutInBudget: true
    });

    const preserved = await profileRepo.get();
    expect(preserved?.weightKg).toBe(74.2);
    expect(preserved?.activePhase?.title).toBe('12周腹肌刷脂期');
    expect(preserved?.coachMemory?.injuries).toBe('左肩微痛');

    // Explicitly passing null clears activePhase while keeping coachMemory
    await profileRepo.save({
      gender: 'male',
      age: 26,
      heightCm: 178,
      weightKg: 74.2,
      activityLevel: 'moderate',
      goalType: 'maintain',
      targetCalories: 2300,
      targetProteinG: 130,
      targetCarbsG: 280,
      targetFatG: 68,
      includeWorkoutInBudget: true,
      activePhase: null
    });

    const cleared = await profileRepo.get();
    expect(cleared?.activePhase).toBeNull();
    expect(cleared?.coachMemory?.equipment).toBe('商业健身房');
  });
});
