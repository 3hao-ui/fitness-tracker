import { useMemo, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { TrendingUp } from 'lucide-react';
import type { ExerciseProgressPoint } from '../../domain/workoutAnalytics';

export interface ExerciseProgressChartProps {
  exerciseName: string;
  points: ExerciseProgressPoint[];
}

type ProgressMetricKey = 'bestEstimated1RmKg' | 'bestWeightKg' | 'sessionVolumeKg';

const METRIC_OPTIONS: Array<{
  id: ProgressMetricKey;
  label: string;
  unit: string;
  color: string;
}> = [
  { id: 'bestEstimated1RmKg', label: '预估 1RM', unit: 'kg', color: '#7c3aed' },
  { id: 'bestWeightKg', label: '最高重量', unit: 'kg', color: '#0ea5e9' },
  { id: 'sessionVolumeKg', label: '单次容量', unit: 'kg', color: '#10b981' }
];

interface ProgressTooltipProps {
  active?: boolean;
  payload?: Array<{
    payload?: ExerciseProgressPoint;
  }>;
}

function ProgressTooltip({ active, payload }: ProgressTooltipProps) {
  const point = payload?.[0]?.payload;
  if (!active || !point) return null;

  return (
    <div className="rounded-xl border border-slate-200/90 bg-white/95 backdrop-blur px-3 py-2 shadow-lg text-xs space-y-1 tabular-nums">
      <div className="font-semibold text-slate-800">{point.date}</div>
      <div className="text-slate-600">最佳组：{point.topSetText}</div>
      {point.bestEstimated1RmKg > 0 && (
        <div className="text-violet-700 font-semibold">
          预估 1RM：{point.bestEstimated1RmKg} kg
        </div>
      )}
      <div className="text-emerald-700 font-medium">
        单次有效容量：{point.sessionVolumeKg} kg（{point.workingSetsCount} 组）
      </div>
    </div>
  );
}

export function ExerciseProgressChart({
  exerciseName,
  points
}: ExerciseProgressChartProps) {
  const [metric, setMetric] = useState<ProgressMetricKey>('bestEstimated1RmKg');

  const activeMetric = useMemo(
    () => METRIC_OPTIONS.find((m) => m.id === metric) ?? METRIC_OPTIONS[0],
    [metric]
  );

  if (points.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-3 py-4 text-center text-xs text-slate-500">
        暂无「{exerciseName}」的历史正式组记录。
      </div>
    );
  }

  if (points.length === 1) {
    const only = points[0];
    return (
      <div className="rounded-xl border border-violet-200/70 bg-violet-50/50 px-3.5 py-2.5 text-xs text-violet-900 leading-relaxed tabular-nums">
        <div className="inline-flex items-center gap-1.5 font-semibold">
          <TrendingUp className="h-3.5 w-3.5 text-violet-600 shrink-0" />
          <span>已建立「{exerciseName}」首次力量基准（{only.date}）</span>
        </div>
        <p className="mt-1 text-[11px] text-violet-800/90">
          最佳组 {only.topSetText}
          {only.bestEstimated1RmKg > 0 ? ` · 预估 1RM ${only.bestEstimated1RmKg} kg` : ''} · 单次有效容量{' '}
          {only.sessionVolumeKg} kg。下次再练此动作即可自动连成渐进超负荷成长折线！
        </p>
      </div>
    );
  }

  const firstVal = points[0][metric];
  const latestVal = points[points.length - 1][metric];
  const delta = Math.round((latestVal - firstVal) * 10) / 10;

  return (
    <div className="rounded-xl border border-violet-200/70 bg-violet-50/30 p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {METRIC_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setMetric(opt.id)}
              className={`rounded-lg px-2 py-1 text-[11px] font-semibold transition cursor-pointer ${
                metric === opt.id
                  ? 'bg-violet-600 text-white shadow-xs'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <span
          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold tabular-nums ${
            delta >= 0
              ? 'bg-emerald-100 text-emerald-800'
              : 'bg-amber-100 text-amber-800'
          }`}
        >
          较首次 {delta >= 0 ? `+${delta}` : delta} {activeMetric.unit}（共 {points.length} 次）
        </span>
      </div>

      <div className="w-full min-w-0 h-[175px]">
        <ResponsiveContainer width="100%" height={175}>
          <LineChart data={points} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
            <XAxis
              dataKey="label"
              tick={{ fontSize: 11, fill: '#64748b' }}
              tickLine={false}
              axisLine={{ stroke: '#e2e8f0' }}
            />
            <YAxis
              width={48}
              domain={['auto', 'auto']}
              tick={{ fontSize: 11, fill: '#64748b' }}
              tickLine={false}
              axisLine={false}
            />
            <Tooltip content={<ProgressTooltip />} />
            <Line
              type="monotone"
              dataKey={metric}
              name={activeMetric.label}
              stroke={activeMetric.color}
              strokeWidth={2.5}
              dot={{ r: 3.5, fill: activeMetric.color, stroke: '#ffffff', strokeWidth: 2 }}
              activeDot={{ r: 6, fill: activeMetric.color, stroke: '#ffffff', strokeWidth: 2 }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
