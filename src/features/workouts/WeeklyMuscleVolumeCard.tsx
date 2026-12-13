import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { BarChart3 } from 'lucide-react';
import { workoutRepo } from '../../db/database';
import type { MuscleGroup } from '../../domain/presetWorkouts';
import { summarizeWeeklyMuscleSets } from '../../domain/workoutAnalytics';
import { getWeekDateRange } from '../../utils/date';

export interface WeeklyMuscleVolumeCardProps {
  selectedDate: string;
  onSelectMuscleGroup: (group: MuscleGroup) => void;
}

export function WeeklyMuscleVolumeCard({
  selectedDate,
  onSelectMuscleGroup
}: WeeklyMuscleVolumeCardProps) {
  const weekRange = useMemo(() => getWeekDateRange(selectedDate), [selectedDate]);

  const weekWorkouts =
    useLiveQuery(
      () => workoutRepo.listRange(weekRange.weekStart, weekRange.weekEnd),
      [weekRange.weekStart, weekRange.weekEnd]
    ) ?? [];

  const muscleSummaries = useMemo(
    () => summarizeWeeklyMuscleSets(weekWorkouts),
    [weekWorkouts]
  );

  const totalWeeklySets = useMemo(
    () => muscleSummaries.reduce((sum, item) => sum + item.effectiveSets, 0),
    [muscleSummaries]
  );

  return (
    <section className="rounded-2xl bg-white border border-slate-200/70 shadow-sm p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-violet-50 text-violet-600 shrink-0">
            <BarChart3 className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <h2 className="text-xs sm:text-sm font-bold text-slate-900">
                本周肌群有效组数
              </h2>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 tabular-nums">
                周一~周日 {weekRange.label}
              </span>
            </div>
            <p className="text-[11px] text-slate-500">
              增肌黄金区间 10~20 有效正式组/周（自动排除 W 热身组 · 点击肌群直达动作库）
            </p>
          </div>
        </div>

        <span className="rounded-full bg-violet-50 border border-violet-200/70 px-2.5 py-1 text-xs font-bold text-violet-700 tabular-nums shrink-0">
          本周累计 {totalWeeklySets} 组
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
        {muscleSummaries.map((item) => {
          const percent = Math.min(100, Math.round((item.effectiveSets / item.maxOptimalSets) * 100));
          const barClass =
            item.status === 'optimal'
              ? 'bg-emerald-500'
              : item.status === 'overreaching'
                ? 'bg-amber-500'
                : item.status === 'building'
                  ? 'bg-violet-500'
                  : 'bg-slate-200';
          const statusClass =
            item.status === 'optimal'
              ? 'text-emerald-700 bg-emerald-50 border-emerald-200/70'
              : item.status === 'overreaching'
                ? 'text-amber-800 bg-amber-50 border-amber-200/80'
                : item.status === 'building'
                  ? 'text-violet-700 bg-violet-50 border-violet-200/70'
                  : 'text-slate-500 bg-slate-100 border-slate-200/70';

          return (
            <button
              key={item.muscleGroup}
              type="button"
              onClick={() => onSelectMuscleGroup(item.muscleGroup)}
              className="group rounded-xl border border-slate-200/80 bg-slate-50/50 hover:border-violet-300 hover:bg-violet-50/40 p-2.5 text-left transition space-y-1.5 cursor-pointer"
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-bold text-slate-800 group-hover:text-violet-700">
                  {item.muscleGroup}
                </span>
                <span className="text-xs font-extrabold text-slate-900 tabular-nums">
                  {item.effectiveSets}
                  <span className="text-[10px] font-normal text-slate-400"> / 10~20组</span>
                </span>
              </div>

              <div className="relative h-2 w-full overflow-hidden rounded-full bg-slate-200/80">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${barClass}`}
                  style={{ width: `${percent}%` }}
                />
                {/* 10-set optimal threshold marker (50% of 20-set scale) */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-0 bottom-0 left-1/2 w-[1.5px] bg-white/90"
                />
              </div>

              <div className="flex items-center justify-between gap-1">
                <span
                  className={`inline-block rounded-md border px-1.5 py-0.5 text-[10px] font-semibold truncate ${statusClass}`}
                >
                  {item.statusLabel}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
