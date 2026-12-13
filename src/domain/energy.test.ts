import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TARGET_POTASSIUM_MG,
  DEFAULT_TARGET_SODIUM_MG,
  calculateMetCalories,
  calculateStrengthVolumeKg,
  estimateWorkoutSweatLoss,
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

    // Warmup sets must be excluded from effective working volume
    const volumeWithWarmup = calculateStrengthVolumeKg([
      {
        name: '平板杠铃卧推',
        sets: [
          { weightKg: 40, reps: 12, setType: 'warmup' },
          { weightKg: 60, reps: 10, setType: 'working' },
          { weightKg: 60, reps: 10 }
        ]
      }
    ]);
    expect(volumeWithWarmup).toBe(1200);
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

  it('estimates workout sweat sodium and water loss across MET tiers with rounding and non-positive guards', () => {
    expect(DEFAULT_TARGET_POTASSIUM_MG).toBe(3500);

    // Non-positive duration -> 0
    expect(
      estimateWorkoutSweatLoss({ durationMinutes: 0, metValue: 8.0, category: 'cardio' })
    ).toEqual({ sweatSodiumMg: 0, sweatWaterMl: 0 });
    expect(
      estimateWorkoutSweatLoss({ durationMinutes: -20, metValue: 5.0, category: 'strength' })
    ).toEqual({ sweatSodiumMg: 0, sweatWaterMl: 0 });

    // High MET (>= 7.5): 700 mg/h Na, 750 ml/h water
    // 40 min = 2/3 h -> Na: 466.67 -> 470, Water: 500 -> 500
    expect(
      estimateWorkoutSweatLoss({ durationMinutes: 40, metValue: 7.5, category: 'cardio' })
    ).toEqual({ sweatSodiumMg: 470, sweatWaterMl: 500 });

    // Moderate MET (>= 4.5, < 7.5): 500 mg/h Na, 600 ml/h water
    // 45 min = 0.75 h -> Na: 375 -> 380, Water: 450 -> 450
    expect(
      estimateWorkoutSweatLoss({ durationMinutes: 45, metValue: 4.8, category: 'strength' })
    ).toEqual({ sweatSodiumMg: 380, sweatWaterMl: 450 });

    // Low MET (< 4.5): 300 mg/h Na, 400 ml/h water
    // 30 min = 0.5 h -> Na: 150, Water: 200
    expect(
      estimateWorkoutSweatLoss({ durationMinutes: 30, metValue: 3.8, category: 'strength' })
    ).toEqual({ sweatSodiumMg: 150, sweatWaterMl: 200 });
  });

  it('computes dynamic sodium/water targets from workouts and carb-cycle shifts', () => {
    const workouts: WorkoutLog[] = [
      {
        id: 'w-cardio',
        date: '2026-12-13',
        category: 'cardio',
        title: '跑步',
        durationMinutes: 60,
        metValue: 8.5,
        caloriesBurned: 638,
        isManualCalories: false,
        totalVolumeKg: 0,
        exercises: [],
        updatedAt: 1,
        deletedAt: null,
        syncStatus: 'synced'
      },
      {
        id: 'w-deleted',
        date: '2026-12-13',
        category: 'strength',
        title: '已删除训练',
        durationMinutes: 60,
        metValue: 5.5,
        caloriesBurned: 400,
        isManualCalories: false,
        totalVolumeKg: 2000,
        exercises: [],
        updatedAt: 2,
        deletedAt: 2,
        syncStatus: 'pending'
      }
    ];

    // Standard day with baseProfile (defaults: Na 2000, Water 3000, K 3500)
    const standard = summarizeDailyEnergy(baseProfile, [], workouts, 'standard');
    expect(standard.baseTargetSodiumMg).toBe(2000);
    expect(standard.workoutSodiumBonusMg).toBe(700);
    expect(standard.carbCycleSodiumDeltaMg).toBe(0);
    expect(standard.effectiveTargetSodiumMg).toBe(2700);
    expect(standard.baseTargetWaterMl).toBe(3000);
    expect(standard.workoutWaterBonusMl).toBe(750);
    expect(standard.carbCycleWaterDeltaMl).toBe(0);
    expect(standard.effectiveTargetWaterMl).toBe(3750);
    expect(standard.targetPotassiumMg).toBe(3500);
    expect(standard.carbElectrolyteTip).toBeNull();

    // High-carb day: targetCarbsG = 200 -> high = 270 (+70g) -> 70 * 3.5 = 245 -> clamped to 400ml
    const highSmallDelta = summarizeDailyEnergy(
      { ...baseProfile, targetSodiumMg: 2500, targetWaterMl: 2900, targetPotassiumMg: 3600 },
      [],
      workouts,
      'high'
    );
    expect(highSmallDelta.carbCycleSodiumDeltaMg).toBe(350);
    expect(highSmallDelta.effectiveTargetSodiumMg).toBe(2500 + 700 + 350);
    expect(highSmallDelta.carbCycleWaterDeltaMl).toBe(400);
    expect(highSmallDelta.effectiveTargetWaterMl).toBe(2900 + 750 + 400);
    expect(highSmallDelta.targetPotassiumMg).toBe(3600);
    expect(highSmallDelta.carbElectrolyteTip).toContain('高碳储糖');

    // High-carb day with large carb jump: 400g -> 540g (+140g) -> 140 * 3.5 = 490 -> 500ml
    const highMidDelta = summarizeDailyEnergy(
      { ...baseProfile, targetCarbsG: 400 },
      [],
      [],
      'high'
    );
    expect(highMidDelta.carbCycleWaterDeltaMl).toBe(500);

    // High-carb day upper clamp: 900g -> 1215g (+315g) -> 1102.5 -> clamped to 900ml
    const highMaxDelta = summarizeDailyEnergy(
      { ...baseProfile, targetCarbsG: 900 },
      [],
      [],
      'high'
    );
    expect(highMaxDelta.carbCycleWaterDeltaMl).toBe(900);

    // Low-carb day: baseTargetSodiumMg < 2500 -> +300 Na, +250 ml water
    const lowSmallNa = summarizeDailyEnergy(
      { ...baseProfile, targetSodiumMg: 2000, targetWaterMl: 2800 },
      [],
      [],
      'low'
    );
    expect(lowSmallNa.carbCycleSodiumDeltaMg).toBe(300);
    expect(lowSmallNa.effectiveTargetSodiumMg).toBe(2300);
    expect(lowSmallNa.carbCycleWaterDeltaMl).toBe(250);
    expect(lowSmallNa.effectiveTargetWaterMl).toBe(3050);
    expect(lowSmallNa.carbElectrolyteTip).toContain('低碳排钠期');

    // Low-carb day: baseTargetSodiumMg >= 2500 -> +150 Na, +250 ml water
    const lowHighNa = summarizeDailyEnergy(
      { ...baseProfile, targetSodiumMg: 3000, targetWaterMl: 3200 },
      [],
      [],
      'low'
    );
    expect(lowHighNa.carbCycleSodiumDeltaMg).toBe(150);
    expect(lowHighNa.effectiveTargetSodiumMg).toBe(3150);
    expect(lowHighNa.carbCycleWaterDeltaMl).toBe(250);
    expect(lowHighNa.effectiveTargetWaterMl).toBe(3450);

    // Medium day: deltas = 0, tip = null
    const medium = summarizeDailyEnergy(baseProfile, [], [], 'medium');
    expect(medium.carbCycleSodiumDeltaMg).toBe(0);
    expect(medium.carbCycleWaterDeltaMl).toBe(0);
    expect(medium.carbElectrolyteTip).toBeNull();
  });

  it('aggregates potassiumMg and evaluates all 3 Na/K balance states', () => {
    const makeMeal = (
      id: string,
      sodiumMg: number,
      potassiumMg?: number,
      deletedAt: number | null = null
    ): MealLog => ({
      id,
      date: '2026-12-13',
      mealType: 'lunch',
      title: id,
      portionNote: '1份',
      calories: 400,
      proteinG: 35,
      carbsG: 40,
      fatG: 8,
      sodiumMg,
      potassiumMg,
      items: [],
      source: 'preset',
      updatedAt: 1,
      deletedAt,
      syncStatus: 'synced'
    });

    // 1. high_na_low_k: sodium >= 1500 && potassium < sodium * 0.55
    const highNaLowK = summarizeDailyEnergy(
      baseProfile,
      [
        makeMeal('salty-takeout', 1800, 600),
        makeMeal('legacy-no-k', 200, undefined),
        makeMeal('deleted-k', 100, 3000, 99)
      ],
      []
    );
    expect(highNaLowK.sodiumMg).toBe(2000);
    expect(highNaLowK.potassiumMg).toBe(600);
    expect(highNaLowK.naKBalanceStatus.state).toBe('high_na_low_k');
    expect(highNaLowK.naKBalanceStatus.message).toContain('钠偏高而钾偏低');

    // 2. optimal: potassium >= 1200 && potassium >= sodium * 0.85
    const optimal = summarizeDailyEnergy(
      baseProfile,
      [makeMeal('prep-potato-spinach', 1600, 1500)],
      []
    );
    expect(optimal.potassiumMg).toBe(1500);
    expect(optimal.naKBalanceStatus.state).toBe('optimal');
    expect(optimal.naKBalanceStatus.message).toContain('钠钾比例理想');

    // 3. neutral: neither high_na_low_k nor optimal
    const neutral = summarizeDailyEnergy(
      baseProfile,
      [makeMeal('light-breakfast', 600, 500)],
      []
    );
    expect(neutral.naKBalanceStatus.state).toBe('neutral');
    expect(neutral.naKBalanceStatus.message).toContain('高钾消水肿');
  });

  it('tracks 4-slot per-meal leucine protein threshold (0.4 g/kg) and 14g/1000kcal fiber target', () => {
    const meals: MealLog[] = [
      {
        id: 'b1',
        date: '2026-12-13',
        mealType: 'breakfast',
        title: '燕麦蛋清碗',
        portionNote: '1份',
        calories: 420,
        proteinG: 32,
        carbsG: 50,
        fatG: 8,
        fiberG: 8.5,
        items: [],
        source: 'preset',
        updatedAt: 1,
        deletedAt: null,
        syncStatus: 'synced'
      },
      {
        id: 'l1',
        date: '2026-12-13',
        mealType: 'lunch',
        title: '鸡胸糙米西兰花',
        portionNote: '1份',
        calories: 560,
        proteinG: 46,
        carbsG: 65,
        fatG: 10,
        fiberG: 9.2,
        items: [],
        source: 'preset',
        updatedAt: 2,
        deletedAt: null,
        syncStatus: 'synced'
      },
      {
        id: 's1',
        date: '2026-12-13',
        mealType: 'snack',
        title: '香蕉',
        portionNote: '1根',
        calories: 105,
        proteinG: 1.3,
        carbsG: 27,
        fatG: 0.3,
        fiberG: 2.6,
        items: [],
        source: 'preset',
        updatedAt: 3,
        deletedAt: null,
        syncStatus: 'synced'
      }
    ];

    const summary = summarizeDailyEnergy(baseProfile, meals, []);
    expect(summary.minPerMealProteinG).toBe(30);
    expect(summary.mpsHitCount).toBe(2);
    expect(summary.mealProteinPulses.find((p) => p.mealType === 'breakfast')?.hitThreshold).toBe(
      true
    );
    expect(summary.mealProteinPulses.find((p) => p.mealType === 'snack')?.hitThreshold).toBe(false);
    expect(summary.mealProteinPulses.find((p) => p.mealType === 'dinner')?.hasLoggedMeal).toBe(
      false
    );
    expect(summary.fiberG).toBe(20.3);
    expect(summary.targetFiberG).toBe(27);
  });
});
