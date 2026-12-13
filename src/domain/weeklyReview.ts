import type {
  DailyStatusLog,
  MealLog,
  MealType,
  UserProfile,
  WeightLog,
  WorkoutLog
} from '../types/models';
import {
  computeWeightTrendSeries,
  evaluateWeeklyWeightRate,
  type WeeklyWeightRateEvaluation
} from './adaptiveTdee';
import {
  buildExerciseHistoryMap,
  evaluateSetPr,
  normalizeExerciseKey,
  summarizeWeeklyMuscleSets,
  type WeeklyMuscleGroupSummary
} from './workoutAnalytics';

export interface WeeklyReviewReport {
  weekStart: string;
  weekEnd: string;
  loggedMealDays: number;
  avgIntakeCalories: number;
  avgProteinG: number;
  avgFiberG: number;
  proteinGoalHitDays: number;
  totalMpsPulses: number;
  workoutSessionsCount: number;
  strengthSessionsCount: number;
  cardioMinutes: number;
  totalStrengthVolumeKg: number;
  weeklyPrCount: number;
  muscleSummaries: WeeklyMuscleGroupSummary[];
  optimalMuscles: string[];
  laggingMuscles: string[];
  overreachingMuscles: string[];
  avgSleepHours: number | null;
  weightRateEval: WeeklyWeightRateEvaluation | null;
  actionItems: string[];
}

function roundOne(val: number): number {
  return Math.round(val * 10) / 10;
}

export function buildWeeklyReviewReport(params: {
  weekStart: string;
  weekEnd: string;
  profile: UserProfile;
  weekMeals: MealLog[];
  allWorkoutsUpToWeekEnd: WorkoutLog[];
  recentWeights: WeightLog[];
  weekStatuses: DailyStatusLog[];
}): WeeklyReviewReport {
  const {
    weekStart,
    weekEnd,
    profile,
    weekMeals,
    allWorkoutsUpToWeekEnd,
    recentWeights,
    weekStatuses
  } = params;

  // 1. Nutrition & MPS Pulses aggregation
  const activeWeekMeals = weekMeals.filter(
    (m) => m.deletedAt === null && m.date >= weekStart && m.date <= weekEnd
  );

  const dayNutrition = new Map<
    string,
    {
      calories: number;
      proteinG: number;
      fiberG: number;
      slotProtein: Record<MealType, number>;
    }
  >();

  for (const meal of activeWeekMeals) {
    const entry = dayNutrition.get(meal.date) ?? {
      calories: 0,
      proteinG: 0,
      fiberG: 0,
      slotProtein: { breakfast: 0, lunch: 0, dinner: 0, snack: 0 }
    };
    entry.calories += meal.calories;
    entry.proteinG += meal.proteinG;
    entry.fiberG += meal.fiberG ?? 0;
    entry.slotProtein[meal.mealType] += meal.proteinG;
    dayNutrition.set(meal.date, entry);
  }

  const loggedDaysList = Array.from(dayNutrition.values()).filter((d) => d.calories > 0);
  const loggedMealDays = loggedDaysList.length;
  const avgIntakeCalories =
    loggedMealDays > 0
      ? Math.round(loggedDaysList.reduce((s, d) => s + d.calories, 0) / loggedMealDays)
      : 0;
  const avgProteinG =
    loggedMealDays > 0
      ? roundOne(loggedDaysList.reduce((s, d) => s + d.proteinG, 0) / loggedMealDays)
      : 0;
  const avgFiberG =
    loggedMealDays > 0
      ? roundOne(loggedDaysList.reduce((s, d) => s + d.fiberG, 0) / loggedMealDays)
      : 0;

  const proteinGoalThreshold = profile.targetProteinG * 0.9;
  const proteinGoalHitDays = loggedDaysList.filter((d) => d.proteinG >= proteinGoalThreshold).length;

  const minPerMealProteinG = Math.max(20, Math.round(profile.weightKg * 0.4 * 10) / 10);
  let totalMpsPulses = 0;
  for (const day of loggedDaysList) {
    for (const p of Object.values(day.slotProtein)) {
      if (p >= minPerMealProteinG) {
        totalMpsPulses += 1;
      }
    }
  }

  // 2. Workouts, Tonnage & True Weekly PR Count
  const activeWorkouts = allWorkoutsUpToWeekEnd
    .filter((w) => w.deletedAt === null && w.date <= weekEnd)
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date) || a.updatedAt - b.updatedAt);

  const priorWorkouts = activeWorkouts.filter((w) => w.date < weekStart);
  const weekWorkouts = activeWorkouts.filter((w) => w.date >= weekStart && w.date <= weekEnd);

  const workoutSessionsCount = weekWorkouts.length;
  const strengthSessionsCount = weekWorkouts.filter((w) => w.category === 'strength').length;
  const cardioMinutes = weekWorkouts
    .filter((w) => w.category === 'cardio')
    .reduce((sum, w) => sum + w.durationMinutes, 0);
  const totalStrengthVolumeKg = Math.round(
    weekWorkouts
      .filter((w) => w.category === 'strength')
      .reduce((sum, w) => sum + (w.totalVolumeKg || 0), 0)
  );

  // Replay workouts chronologically inside the week to count honest PR breakthroughs
  let rollingHistory = buildExerciseHistoryMap(priorWorkouts);
  const rollingWorkouts = [...priorWorkouts];
  let weeklyPrCount = 0;

  for (const workout of weekWorkouts) {
    if (workout.category === 'strength') {
      const prExercisesInSession = new Set<string>();
      for (const ex of workout.exercises) {
        const key = normalizeExerciseKey(ex.name);
        if (!key || prExercisesInSession.has(key)) continue;
        const hist = rollingHistory.get(key);
        if (ex.sets.some((set) => evaluateSetPr(set, hist).isPr)) {
          prExercisesInSession.add(key);
          weeklyPrCount += 1;
        }
      }
      rollingWorkouts.push(workout);
      rollingHistory = buildExerciseHistoryMap(rollingWorkouts);
    }
  }

  const muscleSummaries = summarizeWeeklyMuscleSets(weekWorkouts);
  const optimalMuscles = muscleSummaries
    .filter((m) => m.status === 'optimal')
    .map((m) => m.muscleGroup);
  const laggingMuscles = muscleSummaries
    .filter((m) => m.status === 'untrained' || m.status === 'building')
    .map((m) => m.muscleGroup);
  const overreachingMuscles = muscleSummaries
    .filter((m) => m.status === 'overreaching')
    .map((m) => m.muscleGroup);

  // 3. Sleep & Trend Weight
  const validSleeps = weekStatuses
    .filter(
      (s) =>
        s.deletedAt === null &&
        s.date >= weekStart &&
        s.date <= weekEnd &&
        typeof s.sleepHours === 'number' &&
        s.sleepHours > 0
    )
    .map((s) => s.sleepHours as number);
  const avgSleepHours =
    validSleeps.length > 0
      ? roundOne(validSleeps.reduce((sum, h) => sum + h, 0) / validSleeps.length)
      : null;

  const weightsUpToEnd = recentWeights.filter((w) => w.deletedAt === null && w.date <= weekEnd);
  const weightRateEval = evaluateWeeklyWeightRate(
    computeWeightTrendSeries(weightsUpToEnd),
    profile.goalType
  );

  // 4. Deterministic Actionable Coaching Items
  const actionItems: string[] = [];

  if (weightRateEval?.status === 'too_fast_muscle_risk') {
    actionItems.push('下周优先保肌：趋势掉秤偏快，每日增加 150~200 kcal 优质碳水或安排 1 天高碳回填。');
  } else if (weightRateEval?.status === 'plateau') {
    actionItems.push('打破平台期：保持蛋白质不变，下周可微调 100~150 kcal 热量或增加 2 次 30 分钟 Zone 2 爬坡。');
  }

  if (loggedMealDays > 0 && avgProteinG < profile.targetProteinG * 0.9) {
    actionItems.push(
      `补足蛋白缺口：本周日均蛋白 ${avgProteinG}g（低于目标 ${profile.targetProteinG}g），建议在早餐或加餐补一勺乳清/瘦肉凑够每餐 ${minPerMealProteinG}g。`
    );
  }

  if (avgSleepHours !== null && avgSleepHours < 6.8) {
    actionItems.push(
      `优化夜间恢复：本周平均睡眠 ${avgSleepHours}h 偏短，尽量把睡眠拉回 7.5h+（16:00 后减少咖啡因）。`
    );
  }

  if (laggingMuscles.length > 0 && strengthSessionsCount > 0) {
    actionItems.push(
      `补齐薄弱肌群容量：${laggingMuscles.slice(0, 3).join('、')} 本周有效组数未达 10 组，下周分化课表可优先安排。`
    );
  }

  if (actionItems.length === 0) {
    actionItems.push(
      loggedMealDays === 0 && workoutSessionsCount === 0
        ? '本周刚刚起步：坚持记录每日饮食与训练，系统将自动解锁动态 TDEE 与完整周复盘。'
        : '本周执行节奏非常稳健！下周继续按渐进超负荷微调重量或次数，保持蛋白与睡眠稳定。'
    );
  }

  return {
    weekStart,
    weekEnd,
    loggedMealDays,
    avgIntakeCalories,
    avgProteinG,
    avgFiberG,
    proteinGoalHitDays,
    totalMpsPulses,
    workoutSessionsCount,
    strengthSessionsCount,
    cardioMinutes,
    totalStrengthVolumeKg,
    weeklyPrCount,
    muscleSummaries,
    optimalMuscles,
    laggingMuscles,
    overreachingMuscles,
    avgSleepHours,
    weightRateEval,
    actionItems: actionItems.slice(0, 3)
  };
}
