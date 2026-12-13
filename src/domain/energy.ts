import type {
  CarbDayType,
  MealLog,
  StrengthExerciseLog,
  UserProfile,
  WorkoutLog
} from '../types/models';
import {
  resolveEffectiveDailyTargets,
  type EffectiveDailyTargets
} from './carbCycle';
import { calculateBaseTdee, calculateBmr } from './metabolism';

export const DEFAULT_TARGET_SODIUM_MG = 2000;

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
      const exVol = ex.sets.reduce(
        (s, set) => s + Math.max(0, set.weightKg) * Math.max(0, set.reps),
        0
      );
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
  sodiumMg: number;
  equivalentSaltG: number;
  totalStrengthVolumeKg: number;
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

  const bmr = calculateBmr(profile);
  const baseTdee = calculateBaseTdee(bmr, profile.activityLevel);

  const intakeCalories = Math.round(activeMeals.reduce((acc, m) => acc + m.calories, 0));
  const proteinG = Math.round(activeMeals.reduce((acc, m) => acc + m.proteinG, 0) * 10) / 10;
  const carbsG = Math.round(activeMeals.reduce((acc, m) => acc + m.carbsG, 0) * 10) / 10;
  const fatG = Math.round(activeMeals.reduce((acc, m) => acc + m.fatG, 0) * 10) / 10;
  const sodiumMg = Math.round(activeMeals.reduce((acc, m) => acc + (m.sodiumMg ?? 0), 0));
  const equivalentSaltG = sodiumToSaltGrams(sodiumMg);

  const workoutCalories = Math.round(activeWorkouts.reduce((acc, w) => acc + w.caloriesBurned, 0));
  const totalStrengthVolumeKg = Math.round(
    activeWorkouts.reduce((acc, w) => acc + (w.totalVolumeKg || 0), 0)
  );

  const totalBurnedCalories = baseTdee + workoutCalories;
  const workoutBonus = profile.includeWorkoutInBudget ? workoutCalories : 0;
  const remainingCalories = effectiveTargets.targetCalories - intakeCalories + workoutBonus;
  const netDeficit = totalBurnedCalories - intakeCalories;

  return {
    carbDayType: effectiveTargets.carbDayType,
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
    sodiumMg,
    equivalentSaltG,
    totalStrengthVolumeKg
  };
}
