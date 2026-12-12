import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TARGET_SODIUM_MG,
  calculateMetCalories,
  calculateStrengthVolumeKg,
  inferStrengthMet,
  sodiumToSaltGrams,
  summarizeDailyEnergy
} from './energy';
import type { MealLog, UserProfile, WorkoutLog } from '../types/models';

const baseProfile: UserProfile = {
  id: 'current',
  updatedAt: 1,
  deletedAt: null,
  syncStatus: 'synced',
  gender: 'male',
  age: 26,
  heightCm: 178,
  weightKg: 75,
  activityLevel: 'light',
  goalType: 'fat_loss',
  targetCalories: 1900,
  targetProteinG: 135,
  targetCarbsG: 200,
  targetFatG: 60,
  includeWorkoutInBudget: true
};

describe('energy domain formulas', () => {
  it('calculates workout calories via MET * weightKg * hours and guards non-positive inputs', () => {
    // 8.0 MET * 70kg * 0.5h = 280 kcal
    expect(calculateMetCalories(8.0, 70, 30)).toBe(280);
    expect(calculateMetCalories(0, 70, 30)).toBe(0);
    expect(calculateMetCalories(-4, 70, 30)).toBe(0);
    expect(calculateMetCalories(8.0, 0, 30)).toBe(0);
    expect(calculateMetCalories(8.0, -70, 30)).toBe(0);
    expect(calculateMetCalories(8.0, 70, 0)).toBe(0);
    expect(calculateMetCalories(8.0, 70, -15)).toBe(0);
  });

  it('calculates total strength training volume across exercises and sets', () => {
    const volume = calculateStrengthVolumeKg([
      {
        name: '平板杠铃卧推',
        sets: [
          { weightKg: 60, reps: 10 },
          { weightKg: 65, reps: 8 }
        ]
      },
      {
        name: '引体向上',
        sets: [{ weightKg: 0, reps: 10 }]
      },
      {
        name: '异常负值保护',
        sets: [{ weightKg: -20, reps: 10 }]
      }
    ]);
    // 600 + 520 + 0 + 0 = 1120 kg
    expect(volume).toBe(1120);
  });

  it('infers MET tiers for lower-body compound, upper-body compound, and isolation sessions', () => {
    expect(
      inferStrengthMet([{ name: '杠铃深蹲', muscleGroup: '腿部', sets: [{ weightKg: 100, reps: 8 }] }])
    ).toBe(5.8);
    expect(
      inferStrengthMet([{ name: '平板杠铃卧推', muscleGroup: '胸部', sets: [{ weightKg: 70, reps: 8 }] }])
    ).toBe(4.8);
    expect(
      inferStrengthMet([{ name: '哑铃二头弯举', muscleGroup: '手臂', sets: [{ weightKg: 12, reps: 12 }] }])
    ).toBe(3.8);
  });

  it('aggregates daily intake, burn, macros, volume, remaining budget and ignores soft-deleted records', () => {
    const meals: MealLog[] = [
      {
        id: 'm1',
        date: '2026-12-13',
        mealType: 'lunch',
        title: '鸡胸肉饭',
        portionNote: '1份',
        calories: 650,
        proteinG: 48.14,
        carbsG: 75.26,
        fatG: 14.05,
        items: [],
        source: 'manual',
        updatedAt: 1,
        deletedAt: null,
        syncStatus: 'synced'
      },
      {
        id: 'm2-deleted',
        date: '2026-12-13',
        mealType: 'snack',
        title: '误记奶茶',
        portionNote: '1杯',
        calories: 400,
        proteinG: 4,
        carbsG: 60,
        fatG: 15,
        items: [],
        source: 'manual',
        updatedAt: 2,
        deletedAt: 2,
        syncStatus: 'pending'
      }
    ];
    const workouts: WorkoutLog[] = [
      {
        id: 'w1',
        date: '2026-12-13',
        category: 'cardio',
        title: '慢跑',
        durationMinutes: 40,
        metValue: 7.5,
        caloriesBurned: 375,
        isManualCalories: false,
        totalVolumeKg: 0,
        exercises: [],
        updatedAt: 1,
        deletedAt: null,
        syncStatus: 'synced'
      },
      {
        id: 'w2',
        date: '2026-12-13',
        category: 'strength',
        title: '上肢力量',
        durationMinutes: 45,
        metValue: 4.8,
        caloriesBurned: 270,
        isManualCalories: false,
        totalVolumeKg: 1120,
        exercises: [],
        updatedAt: 1,
        deletedAt: null,
        syncStatus: 'synced'
      },
      {
        id: 'w3-deleted',
        date: '2026-12-13',
        category: 'strength',
        title: '误记训练',
        durationMinutes: 30,
        metValue: 5.8,
        caloriesBurned: 220,
        isManualCalories: false,
        totalVolumeKg: 2000,
        exercises: [],
        updatedAt: 2,
        deletedAt: 2,
        syncStatus: 'pending'
      }
    ];

    const summary = summarizeDailyEnergy(baseProfile, meals, workouts);
    expect(summary.bmr).toBe(1738);
    expect(summary.baseTdee).toBe(2346);
    expect(summary.intakeCalories).toBe(650);
    expect(summary.workoutCalories).toBe(645);
    expect(summary.totalBurnedCalories).toBe(2346 + 645);
    expect(summary.remainingCalories).toBe(1900 - 650 + 645);
    expect(summary.netDeficit).toBe(2346 + 645 - 650);
    expect(summary.proteinG).toBe(48.1);
    expect(summary.carbsG).toBe(75.3);
    expect(summary.fatG).toBe(14.1);
    expect(summary.totalStrengthVolumeKg).toBe(1120);
  });

  it('excludes workout calories from remaining budget when includeWorkoutInBudget is false', () => {
    const strictProfile: UserProfile = {
      ...baseProfile,
      includeWorkoutInBudget: false
    };
    const meals: MealLog[] = [
      {
        id: 'm1',
        date: '2026-12-13',
        mealType: 'lunch',
        title: '鸡胸肉饭',
        portionNote: '1份',
        calories: 650,
        proteinG: 48,
        carbsG: 75,
        fatG: 14,
        items: [],
        source: 'manual',
        updatedAt: 1,
        deletedAt: null,
        syncStatus: 'synced'
      }
    ];
    const workouts: WorkoutLog[] = [
      {
        id: 'w1',
        date: '2026-12-13',
        category: 'cardio',
        title: '慢跑',
        durationMinutes: 40,
        metValue: 7.5,
        caloriesBurned: 375,
        isManualCalories: false,
        totalVolumeKg: 0,
        exercises: [],
        updatedAt: 1,
        deletedAt: null,
        syncStatus: 'synced'
      }
    ];

    const summary = summarizeDailyEnergy(strictProfile, meals, workouts);
    expect(summary.workoutCalories).toBe(375);
    expect(summary.totalBurnedCalories).toBe(2346 + 375);
    expect(summary.remainingCalories).toBe(1900 - 650);
    expect(summary.netDeficit).toBe(2346 + 375 - 650);
    expect(summary.sodiumMg).toBe(0);
    expect(summary.equivalentSaltG).toBe(0);
  });

  it('converts sodium mg to equivalent salt grams accurately and exposes default sodium target', () => {
    expect(DEFAULT_TARGET_SODIUM_MG).toBe(2000);
    expect(sodiumToSaltGrams(393)).toBe(1);
    expect(sodiumToSaltGrams(590)).toBe(1.5);
    expect(sodiumToSaltGrams(0)).toBe(0);
    expect(sodiumToSaltGrams(-100)).toBe(0);
  });

  it('aggregates daily sodiumMg and equivalentSaltG while defaulting legacy meals without sodiumMg to 0', () => {
    const meals: MealLog[] = [
      {
        id: 'm-prep-1',
        date: '2026-12-13',
        mealType: 'lunch',
        title: '备赛鸡胸餐(1g盐+生鸡胸+生抽)',
        portionNote: '200g生鸡胸+1g盐+5g生抽',
        calories: 239,
        proteinG: 46.5,
        carbsG: 0.4,
        fatG: 3.8,
        sodiumMg: 393 + 130 + 310, // 1g salt + 200g raw chicken + 5g soy sauce = 833mg
        items: [],
        source: 'preset',
        updatedAt: 1,
        deletedAt: null,
        syncStatus: 'synced'
      },
      {
        id: 'm-legacy',
        date: '2026-12-13',
        mealType: 'snack',
        title: '旧版未记录钠餐食',
        portionNote: '1份',
        calories: 100,
        proteinG: 5,
        carbsG: 15,
        fatG: 2,
        items: [],
        source: 'manual',
        updatedAt: 2,
        deletedAt: null,
        syncStatus: 'synced'
      },
      {
        id: 'm-deleted-high-sodium',
        date: '2026-12-13',
        mealType: 'dinner',
        title: '已删除高钠餐',
        portionNote: '1份',
        calories: 500,
        proteinG: 20,
        carbsG: 50,
        fatG: 20,
        sodiumMg: 1500,
        items: [],
        source: 'manual',
        updatedAt: 3,
        deletedAt: 3,
        syncStatus: 'pending'
      }
    ];

    const summary = summarizeDailyEnergy(baseProfile, meals, []);
    expect(summary.sodiumMg).toBe(833);
    expect(summary.equivalentSaltG).toBe(sodiumToSaltGrams(833));
    expect(summary.equivalentSaltG).toBe(2.12);
  });
});
