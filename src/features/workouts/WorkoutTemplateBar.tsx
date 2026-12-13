import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Bookmark, Clock, Layers, Play, Trash2 } from 'lucide-react';
import { workoutTemplateRepo } from '../../db/database';
import {
  PRESET_WORKOUT_TEMPLATES,
  type WorkoutSplitSystem
} from '../../domain/presetWorkouts';
import type { WorkoutTemplateExercise } from '../../types/models';

export interface LoadableWorkoutTemplate {
  name: string;
  splitTag: string;
  defaultDurationMinutes: number;
  exercises: WorkoutTemplateExercise[];
}

export interface WorkoutTemplateBarProps {
  onLoadTemplate: (template: LoadableWorkoutTemplate) => void;
}

type TemplateFilterTab = '全部' | WorkoutSplitSystem | '我的模板';

export function WorkoutTemplateBar({ onLoadTemplate }: WorkoutTemplateBarProps) {
  const [activeTab, setActiveTab] = useState<TemplateFilterTab>('全部');

  const customTemplates = useLiveQuery(() => workoutTemplateRepo.listActive(), []) ?? [];

  const visibleCards = useMemo(() => {
    const builtIns = PRESET_WORKOUT_TEMPLATES.map((tpl) => ({
      id: tpl.id,
      name: tpl.name,
      splitTag: tpl.splitTag as string,
      defaultDurationMinutes: tpl.defaultDurationMinutes,
      exercises: tpl.exercises,
      isCustom: false
    }));

    const customs = customTemplates.map((tpl) => ({
      id: tpl.id,
      name: tpl.name,
      splitTag: tpl.splitTag || '我的自定义',
      defaultDurationMinutes: tpl.defaultDurationMinutes,
      exercises: tpl.exercises,
      isCustom: true
    }));

    if (activeTab === '全部') {
      return [...customs, ...builtIns];
    }
    if (activeTab === '我的模板') {
      return customs;
    }
    return builtIns.filter((item) => item.splitTag === activeTab);
  }, [activeTab, customTemplates]);

  const tabs: Array<{ id: TemplateFilterTab; label: string }> = [
    { id: '全部', label: '全部课表' },
    { id: '推拉腿 PPL', label: '推拉腿 PPL' },
    { id: '上下肢分化', label: '上下肢分化' },
    { id: '五分化', label: '五分化' },
    { id: '我的模板', label: `⭐ 我的模板 (${customTemplates.length})` }
  ];

  return (
    <section className="rounded-2xl bg-white border border-slate-200/70 shadow-sm p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 shrink-0">
            <Layers className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-xs sm:text-sm font-bold text-slate-900">
              一键分化课表 & 自定义模板
            </h3>
            <p className="text-[11px] text-slate-500">
              载入后将自动带出每个动作的上次历史重量，支持随时把下方动作存为你的专属模板
            </p>
          </div>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1">
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition cursor-pointer ${
                active
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {visibleCards.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-5 text-center text-xs text-slate-500">
          你还没有保存自定义模板。在下方添加好常用动作后，点击「⭐ 存为我的课表模板」即可无限次一键复用！
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {visibleCards.map((tpl) => {
            const previewNames = tpl.exercises
              .slice(0, 3)
              .map((ex) => ex.name)
              .join(' · ');
            const totalSets = tpl.exercises.reduce((sum, ex) => sum + ex.defaultSets, 0);

            return (
              <div
                key={tpl.id}
                className="rounded-xl border border-slate-200/80 bg-slate-50/50 hover:border-indigo-300 hover:bg-indigo-50/30 p-3 flex flex-col justify-between gap-2.5 transition"
              >
                <div className="space-y-1">
                  <div className="flex items-start justify-between gap-1.5">
                    <div className="min-w-0">
                      <span
                        className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                          tpl.isCustom
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-indigo-100 text-indigo-700'
                        }`}
                      >
                        {tpl.isCustom && <Bookmark className="h-2.5 w-2.5" />}
                        {tpl.splitTag}
                      </span>
                      <div className="mt-1 text-xs sm:text-sm font-bold text-slate-900 leading-snug">
                        {tpl.name}
                      </div>
                    </div>

                    {tpl.isCustom && (
                      <button
                        type="button"
                        onClick={() => void workoutTemplateRepo.softDelete(tpl.id)}
                        aria-label={`删除自定义模板 ${tpl.name}`}
                        className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition shrink-0 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  <p className="text-[11px] text-slate-500 line-clamp-2">
                    {previewNames}
                    {tpl.exercises.length > 3 ? ` 等 ${tpl.exercises.length} 个动作` : ''}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200/60">
                  <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 tabular-nums">
                    <Clock className="h-3 w-3 text-slate-400" />
                    {tpl.defaultDurationMinutes}分 · {totalSets}组
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onLoadTemplate({
                        name: tpl.name,
                        splitTag: tpl.splitTag,
                        defaultDurationMinutes: tpl.defaultDurationMinutes,
                        exercises: tpl.exercises
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-2.5 py-1 text-[11px] font-semibold text-white transition cursor-pointer"
                  >
                    <Play className="h-3 w-3" />
                    一键载入
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
