import { describe, expect, it } from 'vitest';
import {
  CARB_DAY_OPTIONS,
  DEFAULT_TARGET_WATER_ML,
  resolveEffectiveDailyTargets
} from './carbCycle';
import { summarizeDailyEnergy } from './energy';
import { calculateRecommendedGoals } from './metabolism';
import type { MealLog, UserProfile, WorkoutLog } from '../types/models';

const baseProfile: UserProfile = {
  id: 'current',
  updatedAt: 1,
  deletedAt: null,
  syncStatus: 'synced',
  gender: 'male',
  age: 28,
  heightCm: 178,
  weightKg: 75,
  activityLevel: 'moderate',
  goalType: 'fat_loss',
  targetCalories: 1900,
  targetProteinG: 150,
  targetCarbsG: 200,
  targetFatG: 60,
  targetWaterMl: 3000,
  includeWorkoutInBudget: true
};

describe('carbCycle & hydration targets', () => {
  it('exposes default water target and all 4 carb day options', () => {
    expect(DEFAULT_TARGET_WATER_ML).toBe(3000);
    expect(CARB_DAY_OPTIONS.map((o) => o.id)).toEqual(['standard', 'high', 'medium', 'low']);
    for (const option of CARB_DAY_OPTIONS) {
      expect(option.label.length).toBeGreaterThan(0);
      expect(option.shortLabel.length).toBeGreaterThan(0);
      expect(option.description.length).toBeGreaterThan(0);
    }
  });

  it('calculates recommended targetWaterMl scaled by weight and activity tier with [2000, 5500] clamp', () => {
    const standard = calculateRecommendedGoals({
      gender: 'male',
      weightKg: 75,
      heightCm: 178,
      age: 26,
      activityLevel: 'light',
      goalType: 'fat_loss'
    });
    expect(standard.targetWaterMl).toBe(2900); // 75 * 38 = 2850 -> 2900

    const light = calculateRecommendedGoals({
      gender: 'female',
      weightKg: 45,
      heightCm: 158,
      age: 24,
      activityLevel: 'light',
      goalType: 'fat_loss'
    });
    expect(light.targetWaterMl).toBe(2000); // 45 * 38 = 1710 -> clamped to 2000

    const heavy = calculateRecommendedGoals({
      gender: 'male',
      weightKg: 140,
      heightCm: 192,
      age: 30,
      activityLevel: 'active',
      goalType: 'muscle_gain'
    });
    expect(heavy.targetWaterMl).toBe(5500); // 140 * 46 = 6440 -> clamped to 5500
  });

  it('keeps base profile macros unchanged on standard and medium carb days', () => {
    const standard = resolveEffectiveDailyTargets(baseProfile, 'standard');
    expect(standard.carbDayType).toBe('standard');
    expect(standard.label).toBe('标准基准日');
    expect(standard.shortLabel).toBe('标准日');
    expect(standard.targetCalories).toBe(1900);
    expect(standard.targetProteinG).toBe(150);
    expect(standard.targetCarbsG).toBe(200);
    expect(standard.targetFatG).toBe(60);

    const medium = resolveEffectiveDailyTargets(baseProfile, 'medium');
    expect(medium.carbDayType).toBe('medium');
    expect(medium.label).toBe('中碳日 · 胸/肩/臂常规练');
    expect(medium.shortLabel).toBe('⚡ 中碳日');
    expect(medium.targetCalories).toBe(1900);
    expect(medium.targetProteinG).toBe(150);
    expect(medium.targetCarbsG).toBe(200);
    expect(medium.targetFatG).toBe(60);
  });

  it('raises carbs by 35%, cuts fat by 25% (floor 25g), and recalculates calories on high carb days', () => {
    const high = resolveEffectiveDailyTargets(baseProfile, 'high');
    // protein = 150, carbs = round(200 * 1.35) = 270, fat = max(25, round(60 * 0.75)) = 45
    // calories = 150*4 + 270*4 + 45*9 = 600 + 1080 + 405 = 2085
    expect(high.carbDayType).toBe('high');
    expect(high.label).toBe('高碳日 · 练腿/练背充能');
    expect(high.shortLabel).toBe('🔥 高碳日');
    expect(high.targetProteinG).toBe(150);
    expect(high.targetCarbsG).toBe(270);
    expect(high.targetFatG).toBe(45);
    expect(high.targetCalories).toBe(2085);

    // Fat floor check when base fat is low (e.g. 30g -> 30 * 0.75 = 22.5 -> clamped to 25g)
    const lowFatHigh = resolveEffectiveDailyTargets(
      { targetCalories: 1400, targetProteinG: 120, targetCarbsG: 160, targetFatG: 30 },
      'high'
    );
    expect(lowFatHigh.targetFatG).toBe(25);
    expect(lowFatHigh.targetCarbsG).toBe(216);
    expect(lowFatHigh.targetCalories).toBe(120 * 4 + 216 * 4 + 25 * 9);
  });

  it('boosts protein by 8%, cuts carbs to 55% (floor 50g), lifts fat by 15% on low carb days', () => {
    const low = resolveEffectiveDailyTargets(baseProfile, 'low');
    // protein = round(150 * 1.08) = 162, carbs = max(50, round(200 * 0.55)) = 110, fat = round(60 * 1.15) = 69
    // calories = 162*4 + 110*4 + 69*9 = 648 + 440 + 621 = 1709
    expect(low.carbDayType).toBe('low');
    expect(low.label).toBe('低碳日 · 休息/刷脂日');
    expect(low.shortLabel).toBe('💧 低碳日');
    expect(low.targetProteinG).toBe(162);
    expect(low.targetCarbsG).toBe(110);
    expect(low.targetFatG).toBe(69);
    expect(low.targetCalories).toBe(1709);

    // Carb floor check when base carbs is 80g (80 * 0.55 = 44 -> clamped to 50g)
    const tinyCarbLow = resolveEffectiveDailyTargets(
      { targetCalories: 1300, targetProteinG: 125, targetCarbsG: 80, targetFatG: 40 },
      'low'
    );
    expect(tinyCarbLow.targetCarbsG).toBe(50);
    expect(tinyCarbLow.targetProteinG).toBe(135);
    expect(tinyCarbLow.targetFatG).toBe(46);
    expect(tinyCarbLow.targetCalories).toBe(135 * 4 + 50 * 4 + 46 * 9);
  });

  it('integrates effective carb-day calorie budget into summarizeDailyEnergy', () => {
    const meals: MealLog[] = [
      {
        id: 'm1',
        date: '2026-12-13',
        mealType: 'lunch',
        title: '练后米糊鸡胸餐',
        portionNote: '1份',
        calories: 700,
        proteinG: 50,
        carbsG: 90,
        fatG: 8,
        items: [],
        source: 'recipe',
        timingTag: 'post_workout',
        updatedAt: 1,
        deletedAt: null,
        syncStatus: 'pending'
      }
    ];
    const workouts: WorkoutLog[] = [
      {
        id: 'w1',
        date: '2026-12-13',
        category: 'strength',
        title: '腿部高容量训练',
        durationMinutes: 60,
        metValue: 5.8,
        caloriesBurned: 435,
        isManualCalories: false,
        totalVolumeKg: 6500,
        exercises: [],
        updatedAt: 1,
        deletedAt: null,
        syncStatus: 'pending'
      }
    ];

    const highSummary = summarizeDailyEnergy(baseProfile, meals, workouts, 'high');
    expect(highSummary.carbDayType).toBe('high');
    expect(highSummary.effectiveTargets.targetCalories).toBe(2085);
    expect(highSummary.remainingCalories).toBe(2085 - 700 + 435);

    const lowSummary = summarizeDailyEnergy(baseProfile, meals, [], 'low');
    expect(lowSummary.carbDayType).toBe('low');
    expect(lowSummary.effectiveTargets.targetCalories).toBe(1709);
    expect(lowSummary.remainingCalories).toBe(1709 - 700);
  });
});
