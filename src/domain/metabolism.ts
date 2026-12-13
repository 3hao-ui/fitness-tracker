import type { ActivityLevel, Gender, GoalType, RecommendedGoals } from '../types/models';

const ACTIVITY_MULTIPLIERS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.35,
  moderate: 1.5,
  active: 1.7
};

const ACTIVITY_SODIUM_TARGETS_MG: Record<ActivityLevel, number> = {
  sedentary: 2000,
  light: 2500,
  moderate: 3000,
  active: 3600
};

const ACTIVITY_POTASSIUM_TARGETS_MG: Record<ActivityLevel, number> = {
  sedentary: 3500,
  light: 3600,
  moderate: 3800,
  active: 4200
};

const ACTIVITY_WATER_ML_PER_KG: Record<ActivityLevel, number> = {
  sedentary: 35,
  light: 38,
  moderate: 42,
  active: 46
};

export function calculateBmr(params: {
  gender: Gender;
  weightKg: number;
  heightCm: number;
  age: number;
}): number {
  const base = 10 * params.weightKg + 6.25 * params.heightCm - 5 * params.age;
  return Math.round(params.gender === 'male' ? base + 5 : base - 161);
}

export function calculateBaseTdee(bmr: number, activityLevel: ActivityLevel): number {
  return Math.round(bmr * ACTIVITY_MULTIPLIERS[activityLevel]);
}

export function calculateRecommendedGoals(params: {
  gender: Gender;
  weightKg: number;
  heightCm: number;
  age: number;
  activityLevel: ActivityLevel;
  goalType: GoalType;
}): RecommendedGoals {
  const bmr = calculateBmr(params);
  const baseTdee = calculateBaseTdee(bmr, params.activityLevel);

  let targetCalories = baseTdee;
  let proteinPerKg = 1.5;
  let fatPerKg = 0.9;

  if (params.goalType === 'fat_loss') {
    targetCalories = Math.max(bmr, Math.round(baseTdee - 450));
    proteinPerKg = 1.8;
    fatPerKg = 0.8;
  } else if (params.goalType === 'muscle_gain') {
    targetCalories = Math.round(baseTdee + 280);
    proteinPerKg = 1.8;
    fatPerKg = 0.9;
  }

  const targetProteinG = Math.round(params.weightKg * proteinPerKg);
  const targetFatG = Math.round(params.weightKg * fatPerKg);
  const remainingForCarbs = targetCalories - targetProteinG * 4 - targetFatG * 9;
  const targetCarbsG = Math.max(80, Math.round(remainingForCarbs / 4));

  const targetSodiumMg = ACTIVITY_SODIUM_TARGETS_MG[params.activityLevel];
  const targetPotassiumMg = ACTIVITY_POTASSIUM_TARGETS_MG[params.activityLevel];
  const waterPerKg = ACTIVITY_WATER_ML_PER_KG[params.activityLevel];
  const targetWaterMl = Math.min(
    5500,
    Math.max(2000, Math.round((params.weightKg * waterPerKg) / 100) * 100)
  );

  return {
    bmr,
    baseTdee,
    targetCalories,
    targetProteinG,
    targetCarbsG,
    targetFatG,
    targetSodiumMg,
    targetPotassiumMg,
    targetWaterMl
  };
}
