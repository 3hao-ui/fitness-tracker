import { describe, expect, it } from 'vitest';
import {
  FOOD_CATEGORIES,
  PRESET_FOODS,
  isHighPotassiumFood,
  resolveFoodFiberPer100g,
  scalePresetFoodByGrams,
  searchPresetFoods,
  type FoodCategory,
  type WeightBasis
} from './presetFoods';
import {
  MUSCLE_GROUPS,
  PRESET_CARDIO_WORKOUTS,
  PRESET_STRENGTH_EXERCISES,
  PRESET_WORKOUT_TEMPLATES,
  matchesCardioCategory,
  type MuscleGroup
} from './presetWorkouts';

describe('presetFoods domain library', () => {
  it('contains at least 190 unique Chinese & prep foods spanning all 9 categories with raw and condiment counts', () => {
    expect(PRESET_FOODS.length).toBeGreaterThanOrEqual(190);

    const ids = PRESET_FOODS.map((item) => item.id);
    expect(new Set(ids).size).toBe(PRESET_FOODS.length);

    const expectedCategories: FoodCategory[] = [
      '备赛生重食材',
      '油盐酱料',
      '主食粗粮',
      '肉蛋水产',
      '豆奶制品',
      '家常炒菜',
      '蔬菜菌菇',
      '水果坚果',
      '快餐小吃饮品'
    ];
    expect(FOOD_CATEGORIES).toEqual(expectedCategories);

    const rawPrepItems = PRESET_FOODS.filter((item) => item.category === '备赛生重食材');
    expect(rawPrepItems.length).toBeGreaterThanOrEqual(34);
    expect(rawPrepItems.every((item) => item.weightBasis === 'raw')).toBe(true);

    const condimentItems = PRESET_FOODS.filter((item) => item.category === '油盐酱料');
    expect(condimentItems.length).toBeGreaterThanOrEqual(28);
    expect(condimentItems.every((item) => item.weightBasis === 'condiment')).toBe(true);

    const validBases: WeightBasis[] = [
      'raw',
      'condiment',
      'cooked_plain',
      'cooked_seasoned',
      'packaged'
    ];

    for (const category of FOOD_CATEGORIES) {
      const items = PRESET_FOODS.filter((item) => item.category === category);
      expect(items.length).toBeGreaterThanOrEqual(10);
    }

    for (const item of PRESET_FOODS) {
      expect(item.id.trim().length).toBeGreaterThan(0);
      expect(item.name.trim().length).toBeGreaterThan(0);
      expect(FOOD_CATEGORIES).toContain(item.category);
      expect(validBases).toContain(item.weightBasis);
      expect(item.defaultServingGrams).toBeGreaterThan(0);
      expect(item.defaultServingLabel.trim().length).toBeGreaterThan(0);
      expect(item.caloriesPer100g).toBeGreaterThanOrEqual(0);
      expect(item.proteinPer100g).toBeGreaterThanOrEqual(0);
      expect(item.carbsPer100g).toBeGreaterThanOrEqual(0);
      expect(item.fatPer100g).toBeGreaterThanOrEqual(0);
      expect(item.sodiumPer100g).toBeGreaterThanOrEqual(0);
      expect(item.potassiumPer100g).toBeGreaterThanOrEqual(0);
    }
  });

  it('supports searching by food name, alias, category, and weightBasisFilter', () => {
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

    // Weight basis filtering
    const rawOnly = searchPresetFoods('', undefined, 'raw');
    expect(rawOnly.length).toBeGreaterThanOrEqual(36); // 34 prep raw + dry oats + dried yuba
    expect(rawOnly.every((item) => item.weightBasis === 'raw')).toBe(true);
    expect(rawOnly.some((item) => item.name === '燕麦片(干)')).toBe(true);
    expect(rawOnly.some((item) => item.name === '腐竹(干)')).toBe(true);

    const condimentOnly = searchPresetFoods('', undefined, 'condiment');
    expect(condimentOnly.length).toBeGreaterThanOrEqual(28);
    expect(condimentOnly.every((item) => item.weightBasis === 'condiment')).toBe(true);

    const cookedOnly = searchPresetFoods('', undefined, 'cooked');
    expect(cookedOnly.length).toBeGreaterThanOrEqual(100);
    expect(
      cookedOnly.every(
        (item) =>
          item.weightBasis === 'cooked_plain' ||
          item.weightBasis === 'cooked_seasoned' ||
          item.weightBasis === 'packaged'
      )
    ).toBe(true);
    expect(rawOnly.length + condimentOnly.length + cookedOnly.length).toBe(PRESET_FOODS.length);

    // Query + basisFilter combination & everyday raw-weight search terms
    const rawChicken = searchPresetFoods('鸡胸', undefined, 'raw');
    expect(rawChicken.some((item) => item.name === '鸡胸肉(生重)')).toBe(true);
    expect(rawChicken.every((item) => item.weightBasis === 'raw')).toBe(true);

    const rawRiceByCookedTerm = searchPresetFoods('米饭', '备赛生重食材');
    expect(rawRiceByCookedTerm.some((item) => item.id === 'raw-white-rice')).toBe(true);
    expect(rawRiceByCookedTerm[0].caloriesPer100g).toBe(346);

    expect(searchPresetFoods('生米饭', '备赛生重食材').some((i) => i.id === 'raw-white-rice')).toBe(true);
    expect(searchPresetFoods('米饭生重', undefined, 'raw').some((i) => i.id === 'raw-white-rice')).toBe(true);
    expect(searchPresetFoods('米饭 生重', '备赛生重食材').some((i) => i.id === 'raw-white-rice')).toBe(true);
    expect(searchPresetFoods('鸡蛋', '备赛生重食材').length).toBeGreaterThanOrEqual(2);
    expect(searchPresetFoods('燕麦', '备赛生重食材').length).toBeGreaterThanOrEqual(1);
    expect(searchPresetFoods('面条', '备赛生重食材').length).toBeGreaterThanOrEqual(1);
    expect(searchPresetFoods('黄瓜', '备赛生重食材').some((i) => i.id === 'raw-cucumber')).toBe(true);

    // Empty / whitespace query with category returns all items in that category
    const allFruits = searchPresetFoods('   ', '水果坚果');
    expect(allFruits.length).toBe(PRESET_FOODS.filter((f) => f.category === '水果坚果').length);

    // Empty query without category returns all preset foods
    expect(searchPresetFoods('').length).toBe(PRESET_FOODS.length);
  });

  it('scales calories, macros, and sodium accurately including decimal condiment grams', () => {
    const rice = PRESET_FOODS.find((f) => f.id === 'staple-white-rice');
    expect(rice).toBeDefined();
    if (!rice) return;

    const scaled = scalePresetFoodByGrams(rice, 150);
    expect(scaled).toEqual({
      calories: Math.round((rice.caloriesPer100g * 150) / 100),
      proteinG: Math.round(((rice.proteinPer100g * 150) / 100) * 10) / 10,
      carbsG: Math.round(((rice.carbsPer100g * 150) / 100) * 10) / 10,
      fatG: Math.round(((rice.fatPer100g * 150) / 100) * 10) / 10,
      fiberG: Math.round(((resolveFoodFiberPer100g(rice) * 150) / 100) * 10) / 10,
      sodiumMg: Math.round((rice.sodiumPer100g * 150) / 100),
      potassiumMg: Math.round((rice.potassiumPer100g * 150) / 100)
    });

    // Precision condiment checks: 1g salt, 0.5g salt, 5g olive oil
    const salt = PRESET_FOODS.find((f) => f.name === '食盐');
    expect(salt).toBeDefined();
    if (salt) {
      expect(scalePresetFoodByGrams(salt, 1)).toEqual({
        calories: 0,
        proteinG: 0,
        carbsG: 0,
        fatG: 0,
        fiberG: 0,
        sodiumMg: 393,
        potassiumMg: 0
      });
      expect(scalePresetFoodByGrams(salt, 0.5)).toEqual({
        calories: 0,
        proteinG: 0,
        carbsG: 0,
        fatG: 0,
        fiberG: 0,
        sodiumMg: 197,
        potassiumMg: 0
      });
    }

    const oliveOil = PRESET_FOODS.find((f) => f.name === '特级初榨橄榄油');
    expect(oliveOil).toBeDefined();
    if (oliveOil) {
      expect(scalePresetFoodByGrams(oliveOil, 5)).toEqual({
        calories: 45,
        proteinG: 0,
        carbsG: 0,
        fatG: 5,
        fiberG: 0,
        sodiumMg: 0,
        potassiumMg: 0
      });
    }

    // Fiber calibration sanity check: oats & broccoli have high fiber, chicken breast has 0
    const oats = PRESET_FOODS.find((f) => f.name === '燕麦片(干)');
    const chicken = PRESET_FOODS.find((f) => f.id === 'raw-chicken-breast');
    expect(oats && resolveFoodFiberPer100g(oats)).toBeGreaterThanOrEqual(10);
    expect(chicken && resolveFoodFiberPer100g(chicken)).toBe(0);

    // Concrete numerical verification using a custom item for precision
    const sample = {
      id: 'sample-food',
      name: '测试食物',
      category: '主食粗粮' as FoodCategory,
      weightBasis: 'cooked_plain' as WeightBasis,
      defaultServingGrams: 100,
      defaultServingLabel: '1份',
      caloriesPer100g: 116,
      proteinPer100g: 2.6,
      carbsPer100g: 25.9,
      fatPer100g: 0.3,
      fiberPer100g: 2.0,
      sodiumPer100g: 2,
      potassiumPer100g: 320
    };
    // 150g: cal=174, protein=3.9, carbs=38.85 -> 38.9, fat=0.45 -> 0.5, fiber=3, sodium=3, potassium=480
    expect(scalePresetFoodByGrams(sample, 150)).toEqual({
      calories: 174,
      proteinG: 3.9,
      carbsG: 38.9,
      fatG: 0.5,
      fiberG: 3,
      sodiumMg: 3,
      potassiumMg: 480
    });

    // Guard negative and zero grams
    expect(scalePresetFoodByGrams(rice, -50)).toEqual({
      calories: 0,
      proteinG: 0,
      carbsG: 0,
      fatG: 0,
      fiberG: 0,
      sodiumMg: 0,
      potassiumMg: 0
    });
    expect(scalePresetFoodByGrams(rice, 0)).toEqual({
      calories: 0,
      proteinG: 0,
      carbsG: 0,
      fatG: 0,
      fiberG: 0,
      sodiumMg: 0,
      potassiumMg: 0
    });
  });

  it('identifies high-potassium low-sodium natural foods via isHighPotassiumFood', () => {
    const byId = new Map(PRESET_FOODS.map((f) => [f.id, f]));

    for (const heroId of [
      'raw-potato',
      'raw-spinach',
      'fruit-avocado',
      'fruit-banana',
      'raw-chicken-breast',
      'raw-asparagus',
      'veg-asparagus',
      'raw-tomato',
      'raw-cucumber'
    ]) {
      const food = byId.get(heroId);
      expect(food, `Missing ${heroId}`).toBeDefined();
      expect(isHighPotassiumFood(food!), `${heroId} should be high potassium`).toBe(true);
    }

    for (const excludedId of [
      'cond-table-salt',
      'cond-low-sodium-salt',
      'dish-braised-pork-belly',
      'drink-iced-americano',
      'drink-zero-cola'
    ]) {
      const food = byId.get(excludedId);
      expect(food, `Missing ${excludedId}`).toBeDefined();
      expect(isHighPotassiumFood(food!), `${excludedId} should not be high potassium`).toBe(false);
    }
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

  it('includes bodybuilding Zone 2 incline cardio presets and 8 valid split templates', () => {
    const prepZone2 = PRESET_CARDIO_WORKOUTS.filter((c) =>
      matchesCardioCategory(c, 'prep_zone2')
    );
    expect(prepZone2.length).toBeGreaterThanOrEqual(5);
    expect(prepZone2.some((c) => c.id === 'cardio-incline-walk-12-3')).toBe(true);
    expect(prepZone2.some((c) => c.id === 'cardio-fasted-morning-walk')).toBe(true);

    expect(PRESET_WORKOUT_TEMPLATES.length).toBe(8);
    const ids = PRESET_WORKOUT_TEMPLATES.map((t) => t.id);
    expect(new Set(ids).size).toBe(8);
    for (const tpl of PRESET_WORKOUT_TEMPLATES) {
      expect(tpl.name.trim().length).toBeGreaterThan(0);
      expect(tpl.defaultDurationMinutes).toBeGreaterThan(0);
      expect(tpl.exercises.length).toBeGreaterThanOrEqual(4);
      for (const ex of tpl.exercises) {
        expect(ex.defaultSets).toBeGreaterThanOrEqual(1);
        expect(ex.defaultReps).toBeGreaterThanOrEqual(1);
      }
    }
  });
});
