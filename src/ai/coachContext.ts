import {
  computeWeightTrendSeries,
  estimateAdaptiveTdee,
  evaluateWeeklyWeightRate
} from '../domain/adaptiveTdee';
import type { DailyEnergySummary } from '../domain/energy';
import { evaluatePhaseProgress, PHASE_TYPE_META } from '../domain/periodization';
import { buildExerciseHistoryMap, summarizeWeeklyMuscleSets } from '../domain/workoutAnalytics';
import type {
  BodyMeasurementLog,
  DailyStatusLog,
  MealLog,
  MealType,
  UserProfile,
  WeightLog,
  WorkoutLog
} from '../types/models';
import { getWeekDateRange } from '../utils/date';

const MEAL_TYPE_NAMES: Record<MealType, string> = {
  breakfast: '早餐',
  lunch: '午餐',
  dinner: '晚餐',
  snack: '加餐'
};

const READINESS_NAMES = {
  fresh: '精力充沛',
  normal: '状态正常',
  fatigued: '偏疲劳/需注意恢复'
} as const;

export interface CompileAthleteSnapshotParams {
  selectedDate: string;
  profile: UserProfile;
  dailySummary: DailyEnergySummary;
  dailyMeals: MealLog[];
  dailyWorkouts: WorkoutLog[];
  dailyStatus?: DailyStatusLog;
  recentWeights?: WeightLog[];
  recentMeals14d?: MealLog[];
  allWorkouts?: WorkoutLog[];
  latestMeasurement?: BodyMeasurementLog;
}

export function compileAthleteStateSnapshot(params: CompileAthleteSnapshotParams): string {
  const {
    selectedDate,
    profile,
    dailySummary,
    dailyMeals,
    dailyWorkouts,
    dailyStatus,
    recentWeights = [],
    recentMeals14d = [],
    allWorkouts = [],
    latestMeasurement
  } = params;

  const sections: string[] = [];

  // 1. Trend weight & Adaptive TDEE
  const trendSeries = computeWeightTrendSeries(recentWeights);
  const latestTrendWeight =
    trendSeries.length > 0 ? trendSeries[trendSeries.length - 1].trendWeightKg : profile.weightKg;
  const weightRate = evaluateWeeklyWeightRate(trendSeries, profile.goalType);
  const adaptiveTdee = estimateAdaptiveTdee({
    profile,
    meals: recentMeals14d,
    weightLogs: recentWeights
  });

  // 2. Multi-Month Periodization Phase
  if (profile.activePhase) {
    const phase = profile.activePhase;
    const meta = PHASE_TYPE_META[phase.type];
    const progress = evaluatePhaseProgress({
      phase,
      currentDate: selectedDate,
      currentTrendWeightKg: latestTrendWeight,
      currentBodyFatPercent: latestMeasurement?.bodyFatPercent,
      weeklyChangeKg: weightRate?.weeklyChangeKg ?? null,
      gender: profile.gender
    });

    const bfLine =
      phase.targetBodyFatPercent !== undefined
        ? `｜体脂目标：${phase.startBodyFatPercent !== undefined ? `${phase.startBodyFatPercent}% → ` : ''}${
            latestMeasurement?.bodyFatPercent !== undefined
              ? `当前 ${latestMeasurement.bodyFatPercent}% → `
              : ''
          }目标 ${phase.targetBodyFatPercent}%`
        : '';

    const etaText =
      progress.etaWeeks !== null
        ? progress.etaWeeks === 0
          ? '已触及目标体重'
          : `按当前趋势预计还需约 ${progress.etaWeeks} 周`
        : `计划剩余约 ${progress.remainingWeeks} 周`;

    const lines = [
      `【当前多月阶段周期计划】`,
      `- 阶段：${meta.shortBadge}「${phase.title}」（开始于 ${phase.startDate}，当前第 ${progress.currentWeek} / ${phase.durationWeeks} 周）`,
      `- 体重轨迹：起始 ${phase.startWeightKg}kg → 当前平滑趋势 ${latestTrendWeight}kg → 目标 ${phase.targetWeightKg}kg（进度 ${progress.goalProgressPercent}%，${etaText}）${bfLine}`
    ];
    if (progress.transitionTip) {
      lines.push(`- 周期转换提醒：${progress.transitionTip}`);
    }
    sections.push(lines.join('\n'));
  } else {
    sections.push(
      `【当前多月阶段周期计划】\n- 尚未开启多月周期计划（若用户表达减脂练出明显腹肌、干净增肌或维持巩固诉求，请为其测算周期周数与目标，并在回复末尾同时输出 califit-phase 和 califit-goals 块）`
    );
  }

  // 3. Durable Coach Memory (Injuries / Equipment / Food Preferences)
  const mem = profile.coachMemory;
  if (mem && (mem.injuries?.trim() || mem.equipment?.trim() || mem.dietPreferences?.trim())) {
    const memLines = ['【教练长期记忆（以下约束必须在所有饮食与训练建议中严格遵守！）】'];
    if (mem.injuries?.trim()) memLines.push(`- 伤病与动作禁忌：${mem.injuries.trim()}`);
    if (mem.equipment?.trim()) memLines.push(`- 可用训练器械环境：${mem.equipment.trim()}`);
    if (mem.dietPreferences?.trim()) memLines.push(`- 饮食偏好/过敏忌口：${mem.dietPreferences.trim()}`);
    sections.push(memLines.join('\n'));
  }

  // 4. Body Composition & Metabolism Truth
  const bodyLines = [`【身体成分与代谢真相】`];
  bodyLines.push(
    `- 平滑趋势体重：${latestTrendWeight} kg${
      weightRate
        ? `（近 ${weightRate.spanDays} 天折合周变化 ${weightRate.weeklyChangeKg >= 0 ? '+' : ''}${weightRate.weeklyChangeKg} kg/周，状态：${weightRate.badgeText}）`
        : '（近期称重记录不足，尚无趋势速率）'
    }`
  );
  if (adaptiveTdee.ready && adaptiveTdee.adaptiveTdee !== null) {
    const delta = adaptiveTdee.adaptationDeltaKcal ?? 0;
    bodyLines.push(
      `- 实测动态代谢 Adaptive TDEE：${adaptiveTdee.adaptiveTdee} kcal（对比公式 TDEE ${adaptiveTdee.formulaTdee} kcal，差值 ${delta >= 0 ? '+' : ''}${delta} kcal；近 ${adaptiveTdee.loggedDays} 天均摄入 ${adaptiveTdee.avgIntakeCalories} kcal）`
    );
  }
  if (latestMeasurement) {
    const bfText =
      latestMeasurement.bodyFatPercent !== undefined
        ? `美国海军体脂率 ${latestMeasurement.bodyFatPercent}%`
        : '体脂率待测';
    const ffmiText =
      latestMeasurement.normalizedFfmi !== undefined
        ? `，标准化 FFMI ${latestMeasurement.normalizedFfmi}`
        : '';
    bodyLines.push(
      `- 最新围度 (${latestMeasurement.date})：腰围 ${latestMeasurement.waistCm}cm、颈围 ${latestMeasurement.neckCm}cm，${bfText}${ffmiText}`
    );
  }
  sections.push(bodyLines.join('\n'));

  // 5. Today's Detailed Intake, Electrolytes, Recovery & Workouts
  const todayLines = [`【${selectedDate} 当日实时明细】`];
  todayLines.push(
    `- 营养与电解质：热量 ${dailySummary.intakeCalories}/${dailySummary.effectiveTargets.targetCalories} kcal（剩余 ${dailySummary.remainingCalories} kcal）｜蛋 ${dailySummary.proteinG}/${dailySummary.effectiveTargets.targetProteinG}g｜碳 ${dailySummary.carbsG}/${dailySummary.effectiveTargets.targetCarbsG}g｜脂 ${dailySummary.fatG}/${dailySummary.effectiveTargets.targetFatG}g`
  );
  todayLines.push(
    `- 合成脉冲与微营养：每餐蛋白阈值(≥${dailySummary.minPerMealProteinG}g)已触发 ${dailySummary.mpsHitCount}/4 餐｜膳食纤维 ${dailySummary.fiberG}/${dailySummary.targetFiberG}g｜钠 ${dailySummary.sodiumMg}/${dailySummary.effectiveTargetSodiumMg}mg｜钾 ${dailySummary.potassiumMg}/${dailySummary.targetPotassiumMg}mg｜饮水 ${dailyStatus?.waterMl ?? 0}/${dailySummary.effectiveTargetWaterMl}ml`
  );

  if (dailyMeals.length > 0) {
    const mealBriefs = dailyMeals
      .slice(0, 8)
      .map(
        (m) =>
          `${MEAL_TYPE_NAMES[m.mealType]}「${m.title}」(${m.calories}kcal 蛋${m.proteinG}g 碳${m.carbsG}g 脂${m.fatG}g${
            (m.sodiumMg ?? 0) > 0 ? ` 钠${m.sodiumMg}mg` : ''
          })`
      );
    todayLines.push(`- 今日已记录餐食：${mealBriefs.join('；')}`);
  } else {
    todayLines.push('- 今日已记录餐食：暂无');
  }

  if (dailyWorkouts.length > 0) {
    const wBriefs = dailyWorkouts.map((w) =>
      w.category === 'strength'
        ? `${w.title}(${w.durationMinutes}分 容量${w.totalVolumeKg}kg)`
        : `${w.title}(${w.durationMinutes}分 -${w.caloriesBurned}kcal)`
    );
    todayLines.push(`- 今日已完成运动：${wBriefs.join('；')}`);
  }

  if (dailyStatus && (dailyStatus.sleepHours !== undefined || dailyStatus.readiness || dailyStatus.creatineTaken || (dailyStatus.caffeineMg ?? 0) > 0)) {
    const recParts: string[] = [];
    if (dailyStatus.sleepHours !== undefined) recParts.push(`睡眠 ${dailyStatus.sleepHours}h`);
    if (dailyStatus.readiness) recParts.push(`体感 ${READINESS_NAMES[dailyStatus.readiness]}`);
    if (dailyStatus.creatineTaken) recParts.push('已服肌酸');
    if ((dailyStatus.caffeineMg ?? 0) > 0) recParts.push(`咖啡因 ${dailyStatus.caffeineMg}mg`);
    todayLines.push(`- 恢复与补剂状态：${recParts.join(' · ')}`);
  }
  sections.push(todayLines.join('\n'));

  // 6. Weekly Muscle Volume & Representative 1RMs
  const { weekStart, weekEnd } = getWeekDateRange(selectedDate);
  const weekWorkouts = allWorkouts.filter(
    (w) => w.deletedAt === null && w.date >= weekStart && w.date <= weekEnd
  );
  const muscleSummaries = summarizeWeeklyMuscleSets(weekWorkouts);
  const totalWeeklySets = muscleSummaries.reduce((sum, m) => sum + m.effectiveSets, 0);

  if (totalWeeklySets > 0 || allWorkouts.length > 0) {
    const trainingLines = [`【本周肌群训练量 (${weekStart} ~ ${weekEnd}) 与核心力量基准】`];
    const muscleStr = muscleSummaries
      .map((m) => `${m.muscleGroup} ${m.effectiveSets}组`)
      .join('｜');
    trainingLines.push(`- 6 大肌群有效工作组数（推荐 10~20 组/周）：${muscleStr}`);

    const lagging = muscleSummaries
      .filter((m) => m.effectiveSets < 10)
      .map((m) => m.muscleGroup);
    if (lagging.length > 0) {
      trainingLines.push(`- 本周待补齐肌群（<10组）：${lagging.join('、')}`);
    }

    const historyMap = buildExerciseHistoryMap(allWorkouts);
    const topLifts = Array.from(historyMap.values())
      .filter((h) => h.bestEstimated1RmKg > 0)
      .sort((a, b) => b.bestEstimated1RmKg - a.bestEstimated1RmKg)
      .slice(0, 5)
      .map((h) => `${h.exerciseName} 估算1RM ${h.bestEstimated1RmKg}kg (上次 ${h.lastSummaryText})`);
    if (topLifts.length > 0) {
      trainingLines.push(`- 历史核心动作力量基准：${topLifts.join('；')}`);
    }
    sections.push(trainingLines.join('\n'));
  }

  return sections.join('\n\n');
}
