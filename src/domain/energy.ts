import type {
  CarbDayType,
  MealLog,
  MealType,
  StrengthExerciseLog,
  UserProfile,
  WorkoutLog
} from '../types/models';
import {
  DEFAULT_TARGET_WATER_ML,
  resolveEffectiveDailyTargets,
  type EffectiveDailyTargets
} from './carbCycle';
import { calculateBaseTdee, calculateBmr } from './metabolism';

export const DEFAULT_TARGET_SODIUM_MG = 2000;
export const DEFAULT_TARGET_POTASSIUM_MG = 3500;

export type WorkoutSweatEstimate = {
  sweatSodiumMg: number;
  sweatWaterMl: number;
};

export function estimateWorkoutSweatLoss(
  workout: Pick<WorkoutLog, 'durationMinutes' | 'metValue' | 'category'>
): WorkoutSweatEstimate {
  if (!Number.isFinite(workout.durationMinutes) || workout.durationMinutes <= 0) {
    return { sweatSodiumMg: 0, sweatWaterMl: 0 };
  }

  let sodiumPerHour = 300;
  let waterPerHour = 400;

  if (workout.metValue >= 7.5) {
    sodiumPerHour = 700;
    waterPerHour = 750;
  } else if (workout.metValue >= 4.5) {
    sodiumPerHour = 500;
    waterPerHour = 600;
  }

  const hours = workout.durationMinutes / 60;
  return {
    sweatSodiumMg: Math.round((sodiumPerHour * hours) / 10) * 10,
    sweatWaterMl: Math.round((waterPerHour * hours) / 50) * 50
  };
}

export type NaKBalanceStatus = {
  state: 'optimal' | 'high_na_low_k' | 'neutral';
  message: string;
};

export function sodiumToSaltGrams(sodiumMg: number): number {
  const safeSodium = Number.isFinite(sodiumMg) ? Math.max(0, sodiumMg) : 0;
  return Math.round((safeSodium / 393) * 100) / 100;
}

export function calculateMetCalories(
  metValue: number,
  weightKg: number,
  durationMinutes: number
): number {
  if (durationMinutes <= 0 || weightKg <= 0 || metValue <= 0) return 0;
  return Math.round(metValue * weightKg * (durationMinutes / 60));
}

export function calculateStrengthVolumeKg(exercises: StrengthExerciseLog[]): number {
  return Math.round(
    exercises.reduce((sum, ex) => {
      const exVol = ex.sets.reduce((s, set) => {
        if (set.setType === 'warmup') return s;
        return s + Math.max(0, set.weightKg) * Math.max(0, set.reps);
      }, 0);
      return sum + exVol;
    }, 0)
  );
}

export function inferStrengthMet(exercises: StrengthExerciseLog[]): number {
  const joined = exercises.map((e) => `${e.name} ${e.muscleGroup ?? ''}`).join(' ');
  if (/深蹲|硬拉|腿|臀|高翻|全身|抓举/.test(joined)) {
    return 5.8;
  }
  if (/胸|背|卧推|引体|划船|下拉|推举/.test(joined)) {
    return 4.8;
  }
  return 3.8;
}

export interface MealProteinPulse {
  mealType: MealType;
  label: string;
  proteinG: number;
  hitThreshold: boolean;
  hasLoggedMeal: boolean;
}

export interface DailyEnergySummary {
  carbDayType: CarbDayType;
  effectiveTargets: EffectiveDailyTargets;
  bmr: number;
  baseTdee: number;
  intakeCalories: number;
  workoutCalories: number;
  totalBurnedCalories: number;
  remainingCalories: number;
  netDeficit: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  targetFiberG: number;
  minPerMealProteinG: number;
  mealProteinPulses: MealProteinPulse[];
  mpsHitCount: number;
  sodiumMg: number;
  potassiumMg: number;
  equivalentSaltG: number;
  baseTargetSodiumMg: number;
  workoutSodiumBonusMg: number;
  carbCycleSodiumDeltaMg: number;
  effectiveTargetSodiumMg: number;
  baseTargetWaterMl: number;
  workoutWaterBonusMl: number;
  carbCycleWaterDeltaMl: number;
  effectiveTargetWaterMl: number;
  targetPotassiumMg: number;
  naKBalanceStatus: NaKBalanceStatus;
  carbElectrolyteTip: string | null;
  totalStrengthVolumeKg: number;
}

function evaluateNaKBalance(sodiumMg: number, potassiumMg: number): NaKBalanceStatus {
  if (sodiumMg >= 1500 && potassiumMg < sodiumMg * 0.55) {
    return {
      state: 'high_na_low_k',
      message:
        '⚠️ 当前钠偏高而钾偏低，易引起皮下储水浮肿；建议下一餐搭配土豆、红薯、菠菜、口蘑或香蕉等高钾食材拉水入肌'
    };
  }
  if (potassiumMg >= 1200 && potassiumMg >= sodiumMg * 0.85) {
    return {
      state: 'optimal',
      message:
        '✅ 钠钾比例理想（充足钾将水分拽入肌肉细胞内，干爽饱满、泵感更佳）'
    };
  }
  return {
    state: 'neutral',
    message:
      '💡 钠管血容量与充血泵感，钾管肌肉细胞内锁水消肿，推荐搭配「高钾消水肿」天然食材'
  };
}

export function summarizeDailyEnergy(
  profile: UserProfile,
  meals: MealLog[],
  workouts: WorkoutLog[],
  carbDayType: CarbDayType = 'standard'
): DailyEnergySummary {
  const activeMeals = meals.filter((m) => m.deletedAt === null);
  const activeWorkouts = workouts.filter((w) => w.deletedAt === null);
  const effectiveTargets = resolveEffectiveDailyTargets(profile, carbDayType);
  const resolvedCarbDay = effectiveTargets.carbDayType;

  const bmr = calculateBmr(profile);
  const baseTdee = calculateBaseTdee(bmr, profile.activityLevel);

  const intakeCalories = Math.round(activeMeals.reduce((acc, m) => acc + m.calories, 0));
  const proteinG = Math.round(activeMeals.reduce((acc, m) => acc + m.proteinG, 0) * 10) / 10;
  const carbsG = Math.round(activeMeals.reduce((acc, m) => acc + m.carbsG, 0) * 10) / 10;
  const fatG = Math.round(activeMeals.reduce((acc, m) => acc + m.fatG, 0) * 10) / 10;
  const fiberG = Math.round(activeMeals.reduce((acc, m) => acc + (m.fiberG ?? 0), 0) * 10) / 10;
  const targetFiberG =
    profile.targetFiberG ??
    Math.min(45, Math.max(20, Math.round((effectiveTargets.targetCalories / 1000) * 14)));

  // Schoenfeld & Aragon (JISSN 2018): >= 0.4 g/kg per meal triggers maximal MPS leucine threshold
  const minPerMealProteinG = Math.max(20, Math.round(profile.weightKg * 0.4 * 10) / 10);
  const pulseSlots: Array<{ mealType: MealType; label: string }> = [
    { mealType: 'breakfast', label: '早餐' },
    { mealType: 'lunch', label: '午餐' },
    { mealType: 'dinner', label: '晚餐' },
    { mealType: 'snack', label: '加餐' }
  ];
  const mealProteinPulses: MealProteinPulse[] = pulseSlots.map(({ mealType, label }) => {
    const slotMeals = activeMeals.filter((m) => m.mealType === mealType);
    const slotProteinG =
      Math.round(slotMeals.reduce((acc, m) => acc + m.proteinG, 0) * 10) / 10;
    return {
      mealType,
      label,
      proteinG: slotProteinG,
      hitThreshold: slotProteinG >= minPerMealProteinG,
      hasLoggedMeal: slotMeals.length > 0
    };
  });
  const mpsHitCount = mealProteinPulses.filter((p) => p.hitThreshold).length;

  const sodiumMg = Math.round(activeMeals.reduce((acc, m) => acc + (m.sodiumMg ?? 0), 0));
  const potassiumMg = Math.round(activeMeals.reduce((acc, m) => acc + (m.potassiumMg ?? 0), 0));
  const equivalentSaltG = sodiumToSaltGrams(sodiumMg);

  const workoutCalories = Math.round(activeWorkouts.reduce((acc, w) => acc + w.caloriesBurned, 0));
  const totalStrengthVolumeKg = Math.round(
    activeWorkouts.reduce((acc, w) => acc + (w.totalVolumeKg || 0), 0)
  );

  const sweatEstimates = activeWorkouts.map((w) => estimateWorkoutSweatLoss(w));
  const workoutSodiumBonusMg = sweatEstimates.reduce((acc, s) => acc + s.sweatSodiumMg, 0);
  const workoutWaterBonusMl = sweatEstimates.reduce((acc, s) => acc + s.sweatWaterMl, 0);

  const baseTargetSodiumMg = profile.targetSodiumMg ?? DEFAULT_TARGET_SODIUM_MG;
  const carbCycleSodiumDeltaMg =
    resolvedCarbDay === 'high'
      ? 350
      : resolvedCarbDay === 'low'
        ? baseTargetSodiumMg < 2500
          ? 300
          : 150
        : 0;
  const effectiveTargetSodiumMg =
    baseTargetSodiumMg + workoutSodiumBonusMg + carbCycleSodiumDeltaMg;

  const baseTargetWaterMl = profile.targetWaterMl ?? DEFAULT_TARGET_WATER_ML;
  const carbCycleWaterDeltaMl =
    resolvedCarbDay === 'high'
      ? Math.min(
          900,
          Math.max(
            400,
            Math.round(
              (Math.max(0, effectiveTargets.targetCarbsG - profile.targetCarbsG) * 3.5) / 50
            ) * 50
          )
        )
      : resolvedCarbDay === 'low'
        ? 250
        : 0;
  const effectiveTargetWaterMl =
    baseTargetWaterMl + workoutWaterBonusMl + carbCycleWaterDeltaMl;

  const targetPotassiumMg = profile.targetPotassiumMg ?? DEFAULT_TARGET_POTASSIUM_MG;
  const naKBalanceStatus = evaluateNaKBalance(sodiumMg, potassiumMg);
  const carbElectrolyteTip =
    resolvedCarbDay === 'high'
      ? '🔥 高碳储糖：每 1g 肌糖原需锁 3~4g 水并靠钠转运入肌，今日目标已联动上调补水与补钠'
      : resolvedCarbDay === 'low'
        ? '💧 低碳排钠期：胰岛素下降会加速肾脏排钠排水，今日已保底上调补钠与饮水防乏力抽筋'
        : null;

  const totalBurnedCalories = baseTdee + workoutCalories;
  const workoutBonus = profile.includeWorkoutInBudget ? workoutCalories : 0;
  const remainingCalories = effectiveTargets.targetCalories - intakeCalories + workoutBonus;
  const netDeficit = totalBurnedCalories - intakeCalories;

  return {
    carbDayType: resolvedCarbDay,
    effectiveTargets,
    bmr,
    baseTdee,
    intakeCalories,
    workoutCalories,
    totalBurnedCalories,
    remainingCalories,
    netDeficit,
    proteinG,
    carbsG,
    fatG,
    fiberG,
    targetFiberG,
    minPerMealProteinG,
    mealProteinPulses,
    mpsHitCount,
    sodiumMg,
    potassiumMg,
    equivalentSaltG,
    baseTargetSodiumMg,
    workoutSodiumBonusMg,
    carbCycleSodiumDeltaMg,
    effectiveTargetSodiumMg,
    baseTargetWaterMl,
    workoutWaterBonusMl,
    carbCycleWaterDeltaMl,
    effectiveTargetWaterMl,
    targetPotassiumMg,
    naKBalanceStatus,
    carbElectrolyteTip,
    totalStrengthVolumeKg
  };
}
