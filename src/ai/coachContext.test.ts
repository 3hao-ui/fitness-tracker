import { describe, expect, it } from 'vitest';
import { summarizeDailyEnergy } from '../domain/energy';
import type { BodyMeasurementLog, MealLog, UserProfile, WeightLog, WorkoutLog } from '../types/models';
import { compileAthleteStateSnapshot } from './coachContext';

const profile: UserProfile = {
  id: 'current',
  updatedAt: 1,
  deletedAt: null,
  syncStatus: 'pending',
  gender: 'male',
  age: 27,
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
    startDate: '2026-11-15',
    durationWeeks: 12,
    startWeightKg: 76.5,
    targetWeightKg: 70.5,
    startBodyFatPercent: 18,
    targetBodyFatPercent: 12
  },
  coachMemory: {
    injuries: '左肩前束弹响，忌颈后推举',
    equipment: '商业健身房全套器械',
    dietPreferences: '乳糖不耐受，喜欢牛肉和土豆'
  }
};

describe('Athlete state snapshot compiler for AI Coach 2.0', () => {
  it('compiles active phase, durable memory, body composition, today meals, and weekly muscle sets', () => {
    const todayMeals: MealLog[] = [
      {
        id: 'm1',
        updatedAt: 1,
        deletedAt: null,
        syncStatus: 'pending',
        date: '2026-12-13',
        mealType: 'lunch',
        title: '香煎鸡胸配米饭',
        portionNote: '200g生鸡胸+150g米饭',
        calories: 440,
        proteinG: 48,
        carbsG: 42,
        fatG: 6,
        fiberG: 3,
        sodiumMg: 480,
        potassiumMg: 680,
        items: [],
        source: 'preset'
      }
    ];

    const workouts: WorkoutLog[] = [
      {
        id: 'w1',
        updatedAt: 1,
        deletedAt: null,
        syncStatus: 'pending',
        date: '2026-12-13',
        category: 'strength',
        title: '推胸日',
        durationMinutes: 50,
        metValue: 4.8,
        caloriesBurned: 300,
        isManualCalories: false,
        totalVolumeKg: 2400,
        exercises: [
          {
            name: '平板杠铃卧推',
            muscleGroup: '胸部',
            sets: [
              { weightKg: 80, reps: 8 },
              { weightKg: 80, reps: 8 },
              { weightKg: 80, reps: 8 }
            ]
          }
        ]
      }
    ];

    const weights: WeightLog[] = [
      { id: 'wt1', updatedAt: 1, deletedAt: null, syncStatus: 'pending', date: '2026-12-06', weightKg: 75.6 },
      { id: 'wt2', updatedAt: 2, deletedAt: null, syncStatus: 'pending', date: '2026-12-13', weightKg: 74.9 }
    ];

    const latestMeasurement: BodyMeasurementLog = {
      id: 'measure-2026-12-13',
      updatedAt: 1,
      deletedAt: null,
      syncStatus: 'pending',
      date: '2026-12-13',
      waistCm: 81,
      neckCm: 38,
      bodyFatPercent: 14.8,
      normalizedFfmi: 20.6
    };

    const summary = summarizeDailyEnergy(profile, todayMeals, workouts, 'standard');
    const snapshot = compileAthleteStateSnapshot({
      selectedDate: '2026-12-13',
      profile,
      dailySummary: summary,
      dailyMeals: todayMeals,
      dailyWorkouts: workouts,
      dailyStatus: {
        id: 'status-2026-12-13',
        updatedAt: 1,
        deletedAt: null,
        syncStatus: 'pending',
        date: '2026-12-13',
        waterMl: 2200,
        carbDayType: 'standard',
        sleepHours: 6.2,
        readiness: 'normal',
        creatineTaken: true
      },
      recentWeights: weights,
      recentMeals14d: todayMeals,
      allWorkouts: workouts,
      latestMeasurement
    });

    expect(snapshot).toContain('12周腹肌刷脂期');
    expect(snapshot).toContain('左肩前束弹响');
    expect(snapshot).toContain('乳糖不耐受');
    expect(snapshot).toContain('美国海军体脂率 14.8%');
    expect(snapshot).toContain('香煎鸡胸配米饭');
    expect(snapshot).toContain('平板杠铃卧推');
    expect(snapshot).toContain('胸部 3组');
    expect(snapshot).toContain('睡眠 6.2h');
  });
});
