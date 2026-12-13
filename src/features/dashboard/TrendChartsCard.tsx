import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import {
  Activity,
  BarChart3,
  Check,
  ClipboardCheck,
  Dumbbell,
  Flame,
  Scale,
  TrendingDown,
  TrendingUp,
  Trophy
} from 'lucide-react';
import {
  dailyStatusRepo,
  mealRepo,
  profileRepo,
  weightRepo,
  workoutRepo
} from '../../db/database';
import {
  computeWeightTrendSeries,
  estimateAdaptiveTdee,
  evaluateWeeklyWeightRate,
  type WeightTrendPoint
} from '../../domain/adaptiveTdee';
import { calculateBaseTdee, calculateBmr } from '../../domain/metabolism';
import { buildWeeklyReviewReport } from '../../domain/weeklyReview';
import type { UserProfile } from '../../types/models';
import {
  formatShortDate,
  getRecentDates,
  getWeekDateRange,
  shiftDateStr
} from '../../utils/date';

export interface TrendChartsCardProps {
  selectedDate: string;
  profile: UserProfile;
}

interface EnergyPoint {
  date: string;
  label: string;
  intake: number;
  burned: number;
  workout: number;
  deficit: number;
}

interface EnergyTooltipProps {
  active?: boolean;
  payload?: Array<{
    payload?: EnergyPoint;
  }>;
}

interface WeightTooltipProps {
  active?: boolean;
  payload?: Array<{
    payload?: WeightTrendPoint;
  }>;
}

function EnergyTooltip({ active, payload }: EnergyTooltipProps) {
  const point = payload?.[0]?.payload;
  if (!active || !point) return null;

  return (
    <div className="rounded-xl border border-slate-200/90 bg-white/95 backdrop-blur px-3 py-2.5 shadow-lg text-xs">
      <div className="font-semibold text-slate-800 mb-1.5 tabular-nums">{point.date}</div>
      <div className="space-y-1 tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 text-slate-600">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            摄入热量
          </span>
          <span className="font-semibold text-slate-900">{point.intake} kcal</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 text-slate-600">
            <span className="h-2 w-2 rounded-full bg-sky-500" />
            总消耗估算
          </span>
          <span className="font-semibold text-slate-900">{point.burned} kcal</span>
        </div>
        {point.workout > 0 && (
          <div className="flex items-center justify-between gap-4 text-[11px] text-slate-500">
            <span>含运动消耗</span>
            <span>+{point.workout} kcal</span>
          </div>
        )}
        <div className="pt-1 mt-1 border-t border-slate-100 flex items-center justify-between gap-4">
          <span className="text-slate-500">净热量{point.deficit >= 0 ? '缺口' : '盈余'}</span>
          <span
            className={`font-semibold ${
              point.deficit >= 0 ? 'text-emerald-600' : 'text-rose-600'
            }`}
          >
            {Math.abs(point.deficit)} kcal
          </span>
        </div>
      </div>
    </div>
  );
}

function WeightTooltip({ active, payload }: WeightTooltipProps) {
  const point = payload?.[0]?.payload;
  if (!active || !point) return null;

  return (
    <div className="rounded-xl border border-slate-200/90 bg-white/95 backdrop-blur px-3 py-2 shadow-lg text-xs space-y-1">
      <div className="font-semibold text-slate-800 tabular-nums">{point.date}</div>
      <div className="flex items-center justify-between gap-3 tabular-nums">
        <span className="text-slate-500">EWMA 趋势体重</span>
        <span className="font-bold text-emerald-600">{point.trendWeightKg.toFixed(1)} kg</span>
      </div>
      <div className="flex items-center justify-between gap-3 tabular-nums">
        <span className="text-slate-500">当日实测体重</span>
        <span className="font-semibold text-slate-700">{point.rawWeightKg.toFixed(1)} kg</span>
      </div>
      {point.note && <div className="pt-0.5 text-[11px] text-slate-500">{point.note}</div>}
    </div>
  );
}

type TrendViewMode = '7d' | '30d' | 'report';

export function TrendChartsCard({ selectedDate, profile }: TrendChartsCardProps) {
  const [viewMode, setViewMode] = useState<TrendViewMode>('7d');
  const [appliedAdaptiveNotice, setAppliedAdaptiveNotice] = useState(false);

  const rangeDays: 7 | 30 = viewMode === '30d' ? 30 : 7;
  const weekRange = useMemo(() => getWeekDateRange(selectedDate), [selectedDate]);

  const recentDates = useMemo(
    () => getRecentDates(selectedDate, rangeDays),
    [selectedDate, rangeDays]
  );
  const startDate = recentDates[0] ?? selectedDate;
  const endDate = recentDates[recentDates.length - 1] ?? selectedDate;
  const adaptiveStartDate = useMemo(() => shiftDateStr(selectedDate, -20), [selectedDate]);

  const meals =
    useLiveQuery(() => mealRepo.listRange(startDate, endDate), [startDate, endDate]) ?? [];
  const weekMeals =
    useLiveQuery(
      () => mealRepo.listRange(weekRange.weekStart, weekRange.weekEnd),
      [weekRange.weekStart, weekRange.weekEnd]
    ) ?? [];
  const adaptiveMeals =
    useLiveQuery(
      () => mealRepo.listRange(adaptiveStartDate, selectedDate),
      [adaptiveStartDate, selectedDate]
    ) ?? [];
  const workouts =
    useLiveQuery(() => workoutRepo.listRange(startDate, endDate), [startDate, endDate]) ?? [];
  const allWorkouts = useLiveQuery(() => workoutRepo.listAllActive(), []) ?? [];
  const weekStatuses =
    useLiveQuery(
      () => dailyStatusRepo.listRange(weekRange.weekStart, weekRange.weekEnd),
      [weekRange.weekStart, weekRange.weekEnd]
    ) ?? [];
  const allRecentWeights = useLiveQuery(() => weightRepo.listRecent(30), []) ?? [];

  const baseTdee = useMemo(
    () => calculateBaseTdee(calculateBmr(profile), profile.activityLevel),
    [profile]
  );

  const energyData = useMemo<EnergyPoint[]>(() => {
    const intakeByDate = new Map<string, number>();
    for (const meal of meals) {
      intakeByDate.set(meal.date, (intakeByDate.get(meal.date) ?? 0) + meal.calories);
    }

    const workoutByDate = new Map<string, number>();
    for (const workout of workouts) {
      workoutByDate.set(
        workout.date,
        (workoutByDate.get(workout.date) ?? 0) + workout.caloriesBurned
      );
    }

    return recentDates.map((date) => {
      const intake = Math.round(intakeByDate.get(date) ?? 0);
      const workout = Math.round(workoutByDate.get(date) ?? 0);
      const burned = baseTdee + workout;
      return {
        date,
        label: formatShortDate(date),
        intake,
        burned,
        workout,
        deficit: burned - intake
      };
    });
  }, [recentDates, meals, workouts, baseTdee]);

  const fullTrendSeries = useMemo(
    () => computeWeightTrendSeries(allRecentWeights),
    [allRecentWeights]
  );

  const weightData = useMemo<WeightTrendPoint[]>(
    () => fullTrendSeries.slice(-rangeDays),
    [fullTrendSeries, rangeDays]
  );

  const weightDelta = useMemo(() => {
    if (weightData.length < 2) return null;
    const first = weightData[0].trendWeightKg;
    const last = weightData[weightData.length - 1].trendWeightKg;
    return Math.round((last - first) * 10) / 10;
  }, [weightData]);

  const weeklyRateEval = useMemo(
    () => evaluateWeeklyWeightRate(fullTrendSeries, profile.goalType),
    [fullTrendSeries, profile.goalType]
  );

  const adaptiveEval = useMemo(() => {
    const recentWeights21 = allRecentWeights.filter(
      (w) => w.date >= adaptiveStartDate && w.date <= selectedDate
    );
    return estimateAdaptiveTdee({
      profile,
      meals: adaptiveMeals,
      weightLogs: recentWeights21
    });
  }, [profile, adaptiveMeals, allRecentWeights, adaptiveStartDate, selectedDate]);

  const weeklyReport = useMemo(
    () =>
      buildWeeklyReviewReport({
        weekStart: weekRange.weekStart,
        weekEnd: weekRange.weekEnd,
        profile,
        weekMeals,
        allWorkoutsUpToWeekEnd: allWorkouts,
        recentWeights: allRecentWeights,
        weekStatuses
      }),
    [weekRange.weekStart, weekRange.weekEnd, profile, weekMeals, allWorkouts, allRecentWeights, weekStatuses]
  );

  const canApplyAdaptiveTarget =
    adaptiveEval.ready &&
    adaptiveEval.suggestedTargetCalories !== null &&
    Math.abs(adaptiveEval.suggestedTargetCalories - profile.targetCalories) >= 60;

  const handleApplyAdaptiveTarget = async () => {
    if (
      !adaptiveEval.ready ||
      adaptiveEval.suggestedTargetCalories === null ||
      adaptiveEval.suggestedProteinG === null ||
      adaptiveEval.suggestedCarbsG === null ||
      adaptiveEval.suggestedFatG === null
    ) {
      return;
    }
    await profileRepo.patch({
      targetCalories: adaptiveEval.suggestedTargetCalories,
      targetProteinG: adaptiveEval.suggestedProteinG,
      targetCarbsG: adaptiveEval.suggestedCarbsG,
      targetFatG: adaptiveEval.suggestedFatG
    });
    setAppliedAdaptiveNotice(true);
    window.setTimeout(() => setAppliedAdaptiveNotice(false), 2600);
  };

  return (
    <section className="rounded-2xl bg-white border border-slate-200/70 shadow-sm p-4 sm:p-5 space-y-4">
      {/* Header & Range Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
            <BarChart3 className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-semibold text-slate-900">
              周期趋势 & 动态代谢分析
            </h2>
            <p className="text-xs text-slate-500">
              EWMA 平滑趋势体重滤除储水波动 · 追踪真实代谢适应
            </p>
          </div>
        </div>

        <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs font-medium">
          <button
            type="button"
            onClick={() => setViewMode('7d')}
            className={`rounded-lg px-2.5 sm:px-3 py-1.5 transition cursor-pointer ${
              viewMode === '7d'
                ? 'bg-white text-emerald-700 shadow-sm font-semibold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            近 7 天
          </button>
          <button
            type="button"
            onClick={() => setViewMode('30d')}
            className={`rounded-lg px-2.5 sm:px-3 py-1.5 transition cursor-pointer ${
              viewMode === '30d'
                ? 'bg-white text-emerald-700 shadow-sm font-semibold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            近 30 天
          </button>
          <button
            type="button"
            onClick={() => setViewMode('report')}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 sm:px-3 py-1.5 transition cursor-pointer ${
              viewMode === 'report'
                ? 'bg-white text-indigo-700 shadow-sm font-semibold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ClipboardCheck className="h-3.5 w-3.5" />
            <span>本周战报</span>
          </button>
        </div>
      </div>

      {viewMode === 'report' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-indigo-50/70 border border-indigo-200/70 px-3.5 py-2.5">
            <div className="text-xs font-bold text-indigo-900 tabular-nums">
              📋 本周训练与营养复盘战报（周一~周日 {weekRange.label}）
            </div>
            {weeklyReport.avgSleepHours !== null && (
              <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 tabular-nums">
                周均睡眠 {weeklyReport.avgSleepHours} h
              </span>
            )}
          </div>

          {/* 4 Core Weekly KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 tabular-nums">
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 space-y-1">
              <div className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
                <Flame className="h-3.5 w-3.5 text-emerald-600" />
                日均摄入热量
              </div>
              <div className="text-lg font-extrabold text-slate-900">
                {weeklyReport.avgIntakeCalories}{' '}
                <span className="text-xs font-normal text-slate-500">kcal</span>
              </div>
              <div className="text-[11px] text-slate-500">
                已记 {weeklyReport.loggedMealDays}/7 天 · 目标 {profile.targetCalories}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 space-y-1">
              <div className="text-[11px] font-medium text-slate-500">蛋白质 & 合成脉冲</div>
              <div className="text-lg font-extrabold text-emerald-700">
                {weeklyReport.avgProteinG}{' '}
                <span className="text-xs font-normal text-slate-500">g/天</span>
              </div>
              <div className="text-[11px] text-slate-500">
                达标 {weeklyReport.proteinGoalHitDays} 天 · {weeklyReport.totalMpsPulses} 次合成脉冲 · 纤 {weeklyReport.avgFiberG}g
              </div>
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 space-y-1">
              <div className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
                <Scale className="h-3.5 w-3.5 text-sky-600" />
                趋势体重周变化
              </div>
              <div className="text-lg font-extrabold text-slate-900">
                {weeklyReport.weightRateEval
                  ? `${weeklyReport.weightRateEval.weeklyChangeKg > 0 ? '+' : ''}${weeklyReport.weightRateEval.weeklyChangeKg.toFixed(2)} kg`
                  : '待累积'}
              </div>
              <div className="text-[11px] text-slate-500 truncate">
                {weeklyReport.weightRateEval
                  ? weeklyReport.weightRateEval.badgeText
                  : '跨度 ≥4 天体重自动评估'}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-violet-50/60 p-3 space-y-1">
              <div className="inline-flex items-center gap-1 text-[11px] font-medium text-violet-700">
                <Dumbbell className="h-3.5 w-3.5 text-violet-600" />
                本周撸铁 & PR 突破
              </div>
              <div className="text-lg font-extrabold text-violet-900">
                {weeklyReport.totalStrengthVolumeKg}{' '}
                <span className="text-xs font-normal text-violet-700">kg</span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-violet-700">
                <span>
                  力量 {weeklyReport.strengthSessionsCount} 次 · 有氧 {weeklyReport.cardioMinutes} 分
                </span>
                {weeklyReport.weeklyPrCount > 0 && (
                  <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                    <Trophy className="h-2.5 w-2.5" />
                    {weeklyReport.weeklyPrCount} PR
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Weekly Muscle Group Balance Strip */}
          <div className="rounded-xl border border-slate-200/80 bg-white p-3 space-y-2">
            <div className="text-xs font-bold text-slate-800">肌群容量完成度（10~20 有效组/周）</div>
            <div className="flex flex-wrap gap-1.5">
              {weeklyReport.muscleSummaries.map((m) => (
                <span
                  key={m.muscleGroup}
                  className={`rounded-lg border px-2 py-1 text-[11px] font-semibold tabular-nums ${
                    m.status === 'optimal'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : m.status === 'overreaching'
                        ? 'border-amber-200 bg-amber-50 text-amber-800'
                        : m.status === 'building'
                          ? 'border-violet-200 bg-violet-50 text-violet-800'
                          : 'border-slate-200 bg-slate-50 text-slate-500'
                  }`}
                >
                  {m.muscleGroup} {m.effectiveSets}组
                </span>
              ))}
            </div>
          </div>

          {/* Next-Week Actionable Recommendations */}
          <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/50 p-3 space-y-1.5">
            <div className="text-xs font-bold text-emerald-900">下周优化行动清单</div>
            <ul className="space-y-1 text-xs text-slate-700 leading-relaxed">
              {weeklyReport.actionItems.map((item, idx) => (
                <li key={idx} className="flex items-start gap-1.5">
                  <span className="font-bold text-emerald-600">•</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : (
        <>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 1. Calorie Intake vs Burned BarChart */}
        <div className="min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h3 className="text-sm font-semibold text-slate-800">热量收支趋势</h3>
            <div className="flex items-center gap-3 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
                摄入热量
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-sky-500" />
                总消耗估算
              </span>
            </div>
          </div>

          <div className="w-full min-w-0 h-[220px]">
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={energyData} margin={{ top: 8, right: 6, left: -8, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  tickLine={false}
                  axisLine={{ stroke: '#e2e8f0' }}
                  interval={rangeDays === 30 ? 4 : 0}
                />
                <YAxis
                  width={46}
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip content={<EnergyTooltip />} cursor={{ fill: '#f1f5f9', opacity: 0.7 }} />
                <Bar
                  dataKey="intake"
                  name="摄入热量"
                  fill="#10b981"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={rangeDays === 7 ? 20 : 8}
                />
                <Bar
                  dataKey="burned"
                  name="总消耗估算"
                  fill="#0ea5e9"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={rangeDays === 7 ? 20 : 8}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 2. Dual-Line Weight Trend Chart (Raw vs EWMA Trend) */}
        <div className="min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2.5">
              <h3 className="text-sm font-semibold text-slate-800">平滑趋势体重</h3>
              <div className="flex items-center gap-2 text-[11px] text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  趋势线
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-slate-400" />
                  实测
                </span>
              </div>
            </div>

            {weightDelta !== null && (
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums ${
                  weightDelta <= 0
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-amber-50 text-amber-700'
                }`}
              >
                {weightDelta <= 0 ? (
                  <TrendingDown className="h-3.5 w-3.5" />
                ) : (
                  <TrendingUp className="h-3.5 w-3.5" />
                )}
                趋势 {weightDelta > 0 ? `+${weightDelta.toFixed(1)}` : weightDelta.toFixed(1)} kg
              </span>
            )}
          </div>

          {weightData.length < 2 ? (
            <div className="flex h-[220px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 text-center">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white shadow-sm border border-slate-200/70 text-slate-400 mb-2.5">
                <Scale className="h-5 w-5" />
              </div>
              <p className="text-sm font-medium text-slate-700">
                至少记录 2 天体重即可生成 EWMA 平滑趋势线
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {weightData.length === 1
                  ? `当前已有 1 条记录（${weightData[0].date} · ${weightData[0].rawWeightKg.toFixed(1)} kg），下次再记一笔即可连线对比。`
                  : '在上方「快速体重打卡」中输入今日体重即可开始追踪。'}
              </p>
            </div>
          ) : (
            <div className="w-full min-w-0 h-[220px]">
              <ResponsiveContainer width="100%" height={220}>
                <LineChart data={weightData} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    tickLine={false}
                    axisLine={{ stroke: '#e2e8f0' }}
                    interval="preserveStartEnd"
                  />
                  <YAxis
                    width={46}
                    domain={['dataMin - 0.8', 'dataMax + 0.8']}
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(val: number) => val.toFixed(1)}
                  />
                  <Tooltip content={<WeightTooltip />} />
                  <Line
                    type="monotone"
                    dataKey="rawWeightKg"
                    name="当日实测"
                    stroke="#94a3b8"
                    strokeWidth={1.5}
                    strokeDasharray="4 3"
                    dot={{ r: 3, fill: '#94a3b8', stroke: '#ffffff', strokeWidth: 1.5 }}
                    activeDot={{ r: 5, fill: '#64748b', stroke: '#ffffff', strokeWidth: 2 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="trendWeightKg"
                    name="EWMA 趋势体重"
                    stroke="#10b981"
                    strokeWidth={2.75}
                    dot={{ r: 3.5, fill: '#10b981', stroke: '#ffffff', strokeWidth: 2 }}
                    activeDot={{ r: 6, fill: '#059669', stroke: '#ffffff', strokeWidth: 2 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Adaptive TDEE & Weekly Weight-Rate Muscle-Loss Diagnostic Bar */}
      <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800">
            <Activity className="h-3.5 w-3.5 text-emerald-600" />
            <span>动态自适应代谢引擎（Adaptive TDEE）</span>
          </div>

          {weeklyRateEval && (
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                weeklyRateEval.status === 'too_fast_muscle_risk' ||
                weeklyRateEval.status === 'too_fast_fat_risk'
                  ? 'bg-rose-100 text-rose-800'
                  : weeklyRateEval.status === 'optimal' ||
                      weeklyRateEval.status === 'steady_lean'
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-amber-100 text-amber-800'
              }`}
            >
              {weeklyRateEval.badgeText}
            </span>
          )}
        </div>

        {adaptiveEval.ready && adaptiveEval.adaptiveTdee !== null ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="text-xs text-slate-700 leading-relaxed tabular-nums">
              近 {adaptiveEval.weightSpanDays} 天实测代谢{' '}
              <span className="font-extrabold text-emerald-700">
                {adaptiveEval.adaptiveTdee} kcal/天
              </span>
              <span className="text-slate-500">
                （静态公式 {adaptiveEval.formulaTdee} kcal，偏差{' '}
                {adaptiveEval.adaptationDeltaKcal !== null && adaptiveEval.adaptationDeltaKcal > 0
                  ? `+${adaptiveEval.adaptationDeltaKcal}`
                  : adaptiveEval.adaptationDeltaKcal}{' '}
                kcal · 日均摄入 {adaptiveEval.avgIntakeCalories} kcal）
              </span>
            </div>

            {canApplyAdaptiveTarget && adaptiveEval.suggestedTargetCalories !== null && (
              <button
                type="button"
                onClick={() => void handleApplyAdaptiveTarget()}
                className="shrink-0 inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition cursor-pointer tabular-nums"
              >
                <Check className="h-3.5 w-3.5" />
                一键按动态代谢调至 {adaptiveEval.suggestedTargetCalories} kcal
              </button>
            )}
          </div>
        ) : (
          <div className="text-xs text-slate-600 leading-relaxed tabular-nums">
            动态 TDEE 校准学习中：近 21 天已积累{' '}
            <span className="font-bold text-slate-800">
              {adaptiveEval.loggedDays}/{adaptiveEval.requiredLoggedDays} 天
            </span>
            完整饮食与{' '}
            <span className="font-bold text-slate-800">
              {adaptiveEval.weightSpanDays}/{adaptiveEval.requiredWeightSpanDays} 天
            </span>
            体重跨度（当前使用公式基准 {adaptiveEval.formulaTdee} kcal，达标后自动反推你的真实代谢适应）。
          </div>
        )}

        {weeklyRateEval && (
          <p className="text-[11px] text-slate-600 leading-relaxed border-t border-slate-200/70 pt-2">
            {weeklyRateEval.message}
          </p>
        )}

        {appliedAdaptiveNotice && (
          <p className="text-xs font-semibold text-emerald-700">
            ✅ 已按你的真实动态 TDEE 更新每日热量与营养素目标！
          </p>
        )}
      </div>
        </>
      )}
    </section>
  );
}
