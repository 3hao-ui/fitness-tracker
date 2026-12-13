import type { GoalType, MealLog, UserProfile, WeightLog } from '../types/models';
import { formatShortDate, parseLocalDateStr } from '../utils/date';
import { calculateBaseTdee, calculateBmr } from './metabolism';

export interface WeightTrendPoint {
  date: string;
  label: string;
  rawWeightKg: number;
  trendWeightKg: number;
  note?: string;
}

export type WeightRateStatus =
  | 'optimal'
  | 'steady_lean'
  | 'too_fast_muscle_risk'
  | 'too_fast_fat_risk'
  | 'plateau'
  | 'drifting';

export interface WeeklyWeightRateEvaluation {
  weeklyChangeKg: number;
  weeklyRatePercent: number;
  spanDays: number;
  status: WeightRateStatus;
  badgeText: string;
  message: string;
}

export interface AdaptiveTdeeResult {
  ready: boolean;
  formulaTdee: number;
  adaptiveTdee: number | null;
  adaptationDeltaKcal: number | null;
  avgIntakeCalories: number | null;
  loggedDays: number;
  requiredLoggedDays: number;
  weightSpanDays: number;
  requiredWeightSpanDays: number;
  suggestedTargetCalories: number | null;
  suggestedProteinG: number | null;
  suggestedCarbsG: number | null;
  suggestedFatG: number | null;
}

const MS_PER_DAY = 86_400_000;
const BASE_EWMA_ALPHA = 0.25;
const KCAL_PER_KG_TISSUE = 7700;
const REQUIRED_LOGGED_DAYS = 5;
const REQUIRED_WEIGHT_SPAN_DAYS = 6;
const MIN_COMPLETE_DAY_KCAL = 600;

function diffDays(startDate: string, endDate: string): number {
  const a = parseLocalDateStr(startDate).getTime();
  const b = parseLocalDateStr(endDate).getTime();
  return Math.round((b - a) / MS_PER_DAY);
}

function roundTwo(value: number): number {
  return Math.round(value * 100) / 100;
}

export function computeWeightTrendSeries(weightLogs: WeightLog[]): WeightTrendPoint[] {
  const sorted = weightLogs
    .filter((entry) => entry.deletedAt === null && Number.isFinite(entry.weightKg) && entry.weightKg > 0)
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date));

  if (sorted.length === 0) return [];

  const result: WeightTrendPoint[] = [];
  let prevTrend = sorted[0].weightKg;
  let prevDate = sorted[0].date;

  for (let i = 0; i < sorted.length; i += 1) {
    const entry = sorted[i];
    if (i === 0) {
      prevTrend = entry.weightKg;
      prevDate = entry.date;
    } else {
      const gapDays = Math.min(10, Math.max(1, diffDays(prevDate, entry.date)));
      const effectiveAlpha = 1 - Math.pow(1 - BASE_EWMA_ALPHA, gapDays);
      prevTrend = prevTrend + effectiveAlpha * (entry.weightKg - prevTrend);
      prevDate = entry.date;
    }

    result.push({
      date: entry.date,
      label: formatShortDate(entry.date),
      rawWeightKg: roundTwo(entry.weightKg),
      trendWeightKg: roundTwo(prevTrend),
      note: entry.note
    });
  }

  return result;
}

export function evaluateWeeklyWeightRate(
  trendSeries: WeightTrendPoint[],
  goalType: GoalType
): WeeklyWeightRateEvaluation | null {
  if (trendSeries.length < 2) return null;

  const latest = trendSeries[trendSeries.length - 1];
  // Pick a baseline point closest to 7 days prior (at least 4 days prior)
  let baseline: WeightTrendPoint | null = null;
  let bestDist = Infinity;

  for (let i = trendSeries.length - 2; i >= 0; i -= 1) {
    const candidate = trendSeries[i];
    const span = diffDays(candidate.date, latest.date);
    if (span < 4) continue;
    const distFromSeven = Math.abs(span - 7);
    if (distFromSeven < bestDist) {
      bestDist = distFromSeven;
      baseline = candidate;
    }
    if (span >= 14 && baseline) break;
  }

  if (!baseline) return null;

  const spanDays = diffDays(baseline.date, latest.date);
  if (spanDays < 4) return null;

  const deltaTrendKg = latest.trendWeightKg - baseline.trendWeightKg;
  const weeklyChangeKg = roundTwo((deltaTrendKg / spanDays) * 7);
  const weeklyRatePercent = roundTwo((weeklyChangeKg / Math.max(30, latest.trendWeightKg)) * 100);
  const signedPct = `${weeklyRatePercent > 0 ? '+' : ''}${weeklyRatePercent.toFixed(2)}%/周`;

  if (goalType === 'fat_loss') {
    if (weeklyRatePercent < -1.0) {
      return {
        weeklyChangeKg,
        weeklyRatePercent,
        spanDays,
        status: 'too_fast_muscle_risk',
        badgeText: `⚠️ 掉秤过快 ${signedPct}`,
        message:
          '趋势体重降幅超过 1.0%/周（Eric Helms/ISSN 警戒线），瘦体重流失风险高，建议每日上调 +150~200 kcal 碳水保肌'
      };
    }
    if (weeklyRatePercent <= -0.45) {
      return {
        weeklyChangeKg,
        weeklyRatePercent,
        spanDays,
        status: 'optimal',
        badgeText: `✅ 黄金刷脂 ${signedPct}`,
        message: '趋势体重稳步落在 0.5%~1.0%/周 黄金减脂区间，既高效掉脂又最大程度保肌'
      };
    }
    if (weeklyRatePercent <= -0.15) {
      return {
        weeklyChangeKg,
        weeklyRatePercent,
        spanDays,
        status: 'steady_lean',
        badgeText: `🎯 精细保肌 ${signedPct}`,
        message: '趋势体重缓慢下降 (<0.5%/周)，非常适合低体脂备赛精细脱脂与保留力量'
      };
    }
    return {
      weeklyChangeKg,
      weeklyRatePercent,
      spanDays,
      status: 'plateau',
      badgeText: `⏸️ 趋势平台期 ${signedPct}`,
      message:
        '趋势体重近一周基本持平，可能出现代谢适应（NEAT 下降），可微调 -120 kcal 或增加 15 分钟 Zone 2 爬坡'
    };
  }

  if (goalType === 'muscle_gain') {
    if (weeklyRatePercent > 0.55) {
      return {
        weeklyChangeKg,
        weeklyRatePercent,
        spanDays,
        status: 'too_fast_fat_risk',
        badgeText: `⚠️ 涨秤偏快 ${signedPct}`,
        message: '增重超过 0.55%/周易囤积多余体脂，建议每日下调 120~150 kcal 保持干净增肌'
      };
    }
    if (weeklyRatePercent >= 0.15) {
      return {
        weeklyChangeKg,
        weeklyRatePercent,
        spanDays,
        status: 'optimal',
        badgeText: `✅ 干净增肌 ${signedPct}`,
        message: '趋势体重落在 0.2%~0.5%/周 理想增肌速率，瘦体重增长与控脂平衡极佳'
      };
    }
    return {
      weeklyChangeKg,
      weeklyRatePercent,
      spanDays,
      status: 'plateau',
      badgeText: `⏸️ 增重停滞 ${signedPct}`,
      message: '实际代谢消耗已追上当前摄入，建议每日增加 +150~200 kcal 优质碳水重启增长'
    };
  }

  if (Math.abs(weeklyRatePercent) <= 0.3) {
    return {
      weeklyChangeKg,
      weeklyRatePercent,
      spanDays,
      status: 'optimal',
      badgeText: `✅ 稳定维持 ${signedPct}`,
      message: '平滑趋势体重波动在 ±0.3%/周内，当前热量收支高度平衡'
    };
  }

  return {
    weeklyChangeKg,
    weeklyRatePercent,
    spanDays,
    status: 'drifting',
    badgeText: `趋势偏移 ${signedPct}`,
    message:
      weeklyRatePercent > 0
        ? '趋势体重小幅上行，若想维持体重可略减 100~150 kcal/天'
        : '趋势体重小幅下行，若想维持体重可略补 100~150 kcal/天'
  };
}

export function estimateAdaptiveTdee(params: {
  profile: UserProfile;
  meals: MealLog[];
  weightLogs: WeightLog[];
}): AdaptiveTdeeResult {
  const { profile, meals, weightLogs } = params;
  const bmr = calculateBmr(profile);
  const formulaTdee = calculateBaseTdee(bmr, profile.activityLevel);

  const dailyCaloriesMap = new Map<string, number>();
  for (const meal of meals) {
    if (meal.deletedAt !== null) continue;
    dailyCaloriesMap.set(meal.date, (dailyCaloriesMap.get(meal.date) ?? 0) + meal.calories);
  }

  const validIntakeValues = Array.from(dailyCaloriesMap.values()).filter(
    (kcal) => kcal >= MIN_COMPLETE_DAY_KCAL
  );

  const trendSeries = computeWeightTrendSeries(weightLogs);
  const weightSpanDays =
    trendSeries.length >= 2
      ? Math.max(0, diffDays(trendSeries[0].date, trendSeries[trendSeries.length - 1].date))
      : 0;

  if (
    validIntakeValues.length < REQUIRED_LOGGED_DAYS ||
    weightSpanDays < REQUIRED_WEIGHT_SPAN_DAYS
  ) {
    return {
      ready: false,
      formulaTdee,
      adaptiveTdee: null,
      adaptationDeltaKcal: null,
      avgIntakeCalories:
        validIntakeValues.length > 0
          ? Math.round(
              validIntakeValues.reduce((sum, v) => sum + v, 0) / validIntakeValues.length
            )
          : null,
      loggedDays: validIntakeValues.length,
      requiredLoggedDays: REQUIRED_LOGGED_DAYS,
      weightSpanDays,
      requiredWeightSpanDays: REQUIRED_WEIGHT_SPAN_DAYS,
      suggestedTargetCalories: null,
      suggestedProteinG: null,
      suggestedCarbsG: null,
      suggestedFatG: null
    };
  }

  const avgIntakeCalories = Math.round(
    validIntakeValues.reduce((sum, v) => sum + v, 0) / validIntakeValues.length
  );
  const firstTrend = trendSeries[0].trendWeightKg;
  const lastTrend = trendSeries[trendSeries.length - 1].trendWeightKg;
  const dailyTrendDeltaKg = (lastTrend - firstTrend) / weightSpanDays;

  const rawAdaptiveTdee = Math.round(avgIntakeCalories - dailyTrendDeltaKg * KCAL_PER_KG_TISSUE);
  const minSafeTdee = Math.round(bmr * 0.85);
  const maxSafeTdee = Math.round(bmr * 2.6);
  const adaptiveTdee = Math.min(maxSafeTdee, Math.max(minSafeTdee, rawAdaptiveTdee));
  const adaptationDeltaKcal = adaptiveTdee - formulaTdee;

  let suggestedTargetCalories = adaptiveTdee;
  let proteinPerKg = 1.5;
  let fatPerKg = 0.9;

  if (profile.goalType === 'fat_loss') {
    suggestedTargetCalories = Math.max(bmr, Math.round(adaptiveTdee - 450));
    proteinPerKg = 1.8;
    fatPerKg = 0.8;
  } else if (profile.goalType === 'muscle_gain') {
    suggestedTargetCalories = Math.round(adaptiveTdee + 250);
    proteinPerKg = 1.8;
    fatPerKg = 0.9;
  }

  const suggestedProteinG = Math.round(profile.weightKg * proteinPerKg);
  const suggestedFatG = Math.round(profile.weightKg * fatPerKg);
  const remainingForCarbs =
    suggestedTargetCalories - suggestedProteinG * 4 - suggestedFatG * 9;
  const suggestedCarbsG = Math.max(80, Math.round(remainingForCarbs / 4));

  return {
    ready: true,
    formulaTdee,
    adaptiveTdee,
    adaptationDeltaKcal,
    avgIntakeCalories,
    loggedDays: validIntakeValues.length,
    requiredLoggedDays: REQUIRED_LOGGED_DAYS,
    weightSpanDays,
    requiredWeightSpanDays: REQUIRED_WEIGHT_SPAN_DAYS,
    suggestedTargetCalories,
    suggestedProteinG,
    suggestedCarbsG,
    suggestedFatG
  };
}
