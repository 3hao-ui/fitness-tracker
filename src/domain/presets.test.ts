import { describe, expect, it } from 'vitest';
import {
  FOOD_CATEGORIES,
  PRESET_FOODS,
  scalePresetFoodByGrams,
  searchPresetFoods,
  type FoodCategory
} from './presetFoods';
import {
  MUSCLE_GROUPS,
  PRESET_CARDIO_WORKOUTS,
  PRESET_STRENGTH_EXERCISES,
  type MuscleGroup
} from './presetWorkouts';

describe('presetFoods domain library', () => {
  it('contains at least 120 unique Chinese foods spanning all 7 categories', () => {
    expect(PRESET_FOODS.length).toBeGreaterThanOrEqual(120);

    const ids = PRESET_FOODS.map((item) => item.id);
    expect(new Set(ids).size).toBe(PRESET_FOODS.length);

    const expectedCategories: FoodCategory[] = [
      '主食粗粮',
      '肉蛋水产',
      '豆奶制品',
      '家常炒菜',
      '蔬菜菌菇',
      '水果坚果',
      '快餐小吃饮品'
    ];
    expect(FOOD_CATEGORIES).toEqual(expectedCategories);

    for (const category of FOOD_CATEGORIES) {
      const items = PRESET_FOODS.filter((item) => item.category === category);
      expect(items.length).toBeGreaterThanOrEqual(10);
    }

    for (const item of PRESET_FOODS) {
      expect(item.id.trim().length).toBeGreaterThan(0);
      expect(item.name.trim().length).toBeGreaterThan(0);
      expect(FOOD_CATEGORIES).toContain(item.category);
      expect(item.defaultServingGrams).toBeGreaterThan(0);
      expect(item.defaultServingLabel.trim().length).toBeGreaterThan(0);
      expect(item.caloriesPer100g).toBeGreaterThanOrEqual(0);
      expect(item.proteinPer100g).toBeGreaterThanOrEqual(0);
      expect(item.carbsPer100g).toBeGreaterThanOrEqual(0);
      expect(item.fatPer100g).toBeGreaterThanOrEqual(0);
    }
  });

  it('supports searching by food name, alias, and category filtering', () => {
    const tomatoEggMatches = searchPresetFoods('番茄炒蛋');
    expect(tomatoEggMatches.length).toBeGreaterThanOrEqual(2);
    expect(tomatoEggMatches.some((item) => item.name.includes('番茄炒蛋'))).toBe(true);

    // Alias matching (e.g. 西红柿炒鸡蛋 -> 番茄炒蛋, 大米饭 -> 米饭, 伯牙绝弦 / 奶茶 etc.)
    const aliasMatches = searchPresetFoods('西红柿炒鸡蛋');
    expect(aliasMatches.length).toBeGreaterThanOrEqual(1);
    expect(aliasMatches.some((item) => item.name.includes('番茄炒蛋'))).toBe(true);

    // Category filtering
    const homeDishMatches = searchPresetFoods('番茄', '家常炒菜');
    expect(homeDishMatches.length).toBeGreaterThanOrEqual(1);
    expect(homeDishMatches.every((item) => item.category === '家常炒菜')).toBe(true);

    const vegMatches = searchPresetFoods('番茄', '蔬菜菌菇');
    expect(vegMatches.length).toBeGreaterThanOrEqual(1);
    expect(vegMatches.every((item) => item.category === '蔬菜菌菇')).toBe(true);

    // Empty / whitespace query with category returns all items in that category
    const allFruits = searchPresetFoods('   ', '水果坚果');
    expect(allFruits.length).toBe(PRESET_FOODS.filter((f) => f.category === '水果坚果').length);

    // Empty query without category returns all preset foods
    expect(searchPresetFoods('').length).toBe(PRESET_FOODS.length);
  });

  it('scales calories and macros accurately by grams and guards negative grams to 0', () => {
    const rice = PRESET_FOODS.find((f) => f.name === '米饭');
    expect(rice).toBeDefined();
    if (!rice) return;

    const scaled = scalePresetFoodByGrams(rice, 150);
    expect(scaled).toEqual({
      calories: Math.round((rice.caloriesPer100g * 150) / 100),
      proteinG: Math.round(((rice.proteinPer100g * 150) / 100) * 10) / 10,
      carbsG: Math.round(((rice.carbsPer100g * 150) / 100) * 10) / 10,
      fatG: Math.round(((rice.fatPer100g * 150) / 100) * 10) / 10
    });

    // Concrete numerical verification using a custom item for precision
    const sample = {
      id: 'sample-food',
      name: '测试食物',
      category: '主食粗粮' as FoodCategory,
      defaultServingGrams: 100,
      defaultServingLabel: '1份',
      caloriesPer100g: 116,
      proteinPer100g: 2.6,
      carbsPer100g: 25.9,
      fatPer100g: 0.3
    };
    // 150g: cal=174, protein=3.9, carbs=38.85 -> 38.9, fat=0.45 -> 0.5
    expect(scalePresetFoodByGrams(sample, 150)).toEqual({
      calories: 174,
      proteinG: 3.9,
      carbsG: 38.9,
      fatG: 0.5
    });

    // Guard negative and zero grams
    expect(scalePresetFoodByGrams(rice, -50)).toEqual({
      calories: 0,
      proteinG: 0,
      carbsG: 0,
      fatG: 0
    });
    expect(scalePresetFoodByGrams(rice, 0)).toEqual({
      calories: 0,
      proteinG: 0,
      carbsG: 0,
      fatG: 0
    });
  });
});

describe('presetWorkouts domain library', () => {
  it('contains at least 20 unique cardio workouts with positive MET values', () => {
    expect(PRESET_CARDIO_WORKOUTS.length).toBeGreaterThanOrEqual(20);

    const ids = PRESET_CARDIO_WORKOUTS.map((item) => item.id);
    expect(new Set(ids).size).toBe(PRESET_CARDIO_WORKOUTS.length);

    for (const workout of PRESET_CARDIO_WORKOUTS) {
      expect(workout.id.trim().length).toBeGreaterThan(0);
      expect(workout.name.trim().length).toBeGreaterThan(0);
      expect(workout.met).toBeGreaterThan(0);
      expect(workout.defaultMinutes).toBeGreaterThan(0);
      expect(workout.tag.trim().length).toBeGreaterThan(0);
    }
  });

  it('contains at least 28 unique strength exercises across all 6 muscle groups', () => {
    expect(PRESET_STRENGTH_EXERCISES.length).toBeGreaterThanOrEqual(28);

    const ids = PRESET_STRENGTH_EXERCISES.map((item) => item.id);
    expect(new Set(ids).size).toBe(PRESET_STRENGTH_EXERCISES.length);

    const expectedGroups: MuscleGroup[] = ['胸部', '背部', '腿臀', '肩部', '手臂', '核心'];
    expect(MUSCLE_GROUPS).toEqual(expectedGroups);

    for (const group of MUSCLE_GROUPS) {
      const exercises = PRESET_STRENGTH_EXERCISES.filter((ex) => ex.muscleGroup === group);
      expect(exercises.length).toBeGreaterThanOrEqual(4);
    }

    for (const exercise of PRESET_STRENGTH_EXERCISES) {
      expect(exercise.id.trim().length).toBeGreaterThan(0);
      expect(exercise.name.trim().length).toBeGreaterThan(0);
      expect(MUSCLE_GROUPS).toContain(exercise.muscleGroup);
      expect(exercise.defaultWeightKg).toBeGreaterThanOrEqual(0);
      expect(exercise.defaultReps).toBeGreaterThan(0);
    }
  });
});
