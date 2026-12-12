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
import { BarChart3, Scale, TrendingDown, TrendingUp } from 'lucide-react';
import { mealRepo, weightRepo, workoutRepo } from '../../db/database';
import { calculateBaseTdee, calculateBmr } from '../../domain/metabolism';
import type { UserProfile } from '../../types/models';
import { formatShortDate, getRecentDates } from '../../utils/date';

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

interface WeightPoint {
  date: string;
  label: string;
  weightKg: number;
  note?: string;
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
    payload?: WeightPoint;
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
    <div className="rounded-xl border border-slate-200/90 bg-white/95 backdrop-blur px-3 py-2 shadow-lg text-xs">
      <div className="font-semibold text-slate-800 tabular-nums">{point.date}</div>
      <div className="mt-1 flex items-baseline gap-1.5">
        <span className="text-slate-500">记录体重</span>
        <span className="text-sm font-bold text-emerald-600 tabular-nums">
          {point.weightKg.toFixed(1)} kg
        </span>
      </div>
      {point.note && <div className="mt-0.5 text-[11px] text-slate-500">{point.note}</div>}
    </div>
  );
}

export function TrendChartsCard({ selectedDate, profile }: TrendChartsCardProps) {
  const [rangeDays, setRangeDays] = useState<7 | 30>(7);

  const recentDates = useMemo(
    () => getRecentDates(selectedDate, rangeDays),
    [selectedDate, rangeDays]
  );
  const startDate = recentDates[0] ?? selectedDate;
  const endDate = recentDates[recentDates.length - 1] ?? selectedDate;

  const meals =
    useLiveQuery(() => mealRepo.listRange(startDate, endDate), [startDate, endDate]) ?? [];
  const workouts =
    useLiveQuery(() => workoutRepo.listRange(startDate, endDate), [startDate, endDate]) ?? [];
  const weightLogs = useLiveQuery(() => weightRepo.listRecent(rangeDays), [rangeDays]) ?? [];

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

  const weightData = useMemo<WeightPoint[]>(
    () =>
      weightLogs.map((entry) => ({
        date: entry.date,
        label: formatShortDate(entry.date),
        weightKg: entry.weightKg,
        note: entry.note
      })),
    [weightLogs]
  );

  const weightDelta = useMemo(() => {
    if (weightData.length < 2) return null;
    const first = weightData[0].weightKg;
    const last = weightData[weightData.length - 1].weightKg;
    return Math.round((last - first) * 10) / 10;
  }, [weightData]);

  return (
    <section className="rounded-2xl bg-white border border-slate-200/70 shadow-sm p-4 sm:p-5">
      {/* Header & Range Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
            <BarChart3 className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-semibold text-slate-900">周期趋势分析</h2>
            <p className="text-xs text-slate-500">追踪热量收支与体重变化节奏</p>
          </div>
        </div>

        <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs font-medium">
          <button
            type="button"
            onClick={() => setRangeDays(7)}
            className={`rounded-lg px-3 py-1.5 transition cursor-pointer ${
              rangeDays === 7
                ? 'bg-white text-emerald-700 shadow-sm font-semibold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            近 7 天
          </button>
          <button
            type="button"
            onClick={() => setRangeDays(30)}
            className={`rounded-lg px-3 py-1.5 transition cursor-pointer ${
              rangeDays === 30
                ? 'bg-white text-emerald-700 shadow-sm font-semibold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            近 30 天
          </button>
        </div>
      </div>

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

        {/* 2. Weight Trend LineChart */}
        <div className="min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h3 className="text-sm font-semibold text-slate-800">体重变化曲线</h3>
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
                {weightDelta > 0 ? `+${weightDelta.toFixed(1)}` : weightDelta.toFixed(1)} kg
              </span>
            )}
          </div>

          {weightData.length < 2 ? (
            <div className="flex h-[220px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 text-center">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white shadow-sm border border-slate-200/70 text-slate-400 mb-2.5">
                <Scale className="h-5 w-5" />
              </div>
              <p className="text-sm font-medium text-slate-700">至少记录 2 天体重即可生成趋势曲线</p>
              <p className="mt-1 text-xs text-slate-500">
                {weightData.length === 1
                  ? `当前已有 1 条记录（${weightData[0].date} · ${weightData[0].weightKg.toFixed(1)} kg），下次再记一笔即可连线对比。`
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
                    domain={['dataMin - 1', 'dataMax + 1']}
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(val: number) => val.toFixed(1)}
                  />
                  <Tooltip content={<WeightTooltip />} />
                  <Line
                    type="monotone"
                    dataKey="weightKg"
                    name="体重"
                    stroke="#10b981"
                    strokeWidth={2.5}
                    dot={{ r: 4, fill: '#10b981', stroke: '#ffffff', strokeWidth: 2 }}
                    activeDot={{ r: 6, fill: '#059669', stroke: '#ffffff', strokeWidth: 2 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
