import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertCircle,
  BookmarkPlus,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Dumbbell,
  Loader2,
  Play,
  Settings,
  Sparkles
} from 'lucide-react';
import { generatePeriodizedSplitWithAi } from '../../ai/aiClient';
import type { AiSplitTemplateDay, AiWorkoutSplitPlanResult } from '../../ai/schemas';
import { profileRepo, workoutRepo, workoutTemplateRepo } from '../../db/database';
import { PHASE_TYPE_META } from '../../domain/periodization';
import { buildExerciseHistoryMap, summarizeWeeklyMuscleSets } from '../../domain/workoutAnalytics';
import { hasValidAiKey, useSettingsStore } from '../../settings/settingsStore';
import { getWeekDateRange } from '../../utils/date';
import type { LoadableWorkoutTemplate } from './WorkoutTemplateBar';

export interface AiProgramGeneratorCardProps {
  selectedDate: string;
  onLoadTemplate: (template: LoadableWorkoutTemplate) => void;
  onSaved: (toast: string) => void;
  onOpenSettings: () => void;
}

const FREQUENCY_OPTIONS: Array<{ days: 2 | 3 | 4 | 5; label: string }> = [
  { days: 2, label: '2天 全身' },
  { days: 3, label: '3天 推拉腿' },
  { days: 4, label: '4天 上下肢' },
  { days: 5, label: '5天 五分化' }
];

const DURATION_OPTIONS = [45, 60, 75] as const;

const FOCUS_PRESETS = [
  '自动补齐本周弱项肌群并均衡发展',
  '重点雕刻腹肌线条 + 倒三角肩背宽度',
  '重点突破上胸与背部厚度',
  '重点强化臀腿下肢力量与线条'
] as const;

export function AiProgramGeneratorCard({
  selectedDate,
  onLoadTemplate,
  onSaved,
  onOpenSettings
}: AiProgramGeneratorCardProps) {
  const settings = useSettingsStore((state) => state.settings);
  const aiReady = hasValidAiKey(settings.ai);

  const profile = useLiveQuery(() => profileRepo.get(), []);
  const allWorkouts = useLiveQuery(() => workoutRepo.listAllActive(), []) ?? [];

  const [expanded, setExpanded] = useState(false);
  const [daysPerWeek, setDaysPerWeek] = useState<2 | 3 | 4 | 5>(4);
  const [sessionMinutes, setSessionMinutes] = useState<number>(60);
  const [focusGoal, setFocusGoal] = useState<string>(FOCUS_PRESETS[0]);
  const [generating, setGenerating] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [plan, setPlan] = useState<AiWorkoutSplitPlanResult | null>(null);
  const [savedDayIndices, setSavedDayIndices] = useState<Record<number, boolean>>({});
  const [savingAll, setSavingAll] = useState(false);

  const { weeklyMuscleSummaryText, laggingLabel, historicalStrengthText } = useMemo(() => {
    const { weekStart, weekEnd } = getWeekDateRange(selectedDate);
    const weekWorkouts = allWorkouts.filter(
      (w) => w.deletedAt === null && w.date >= weekStart && w.date <= weekEnd
    );
    const summaries = summarizeWeeklyMuscleSets(weekWorkouts);
    const summaryText = summaries.map((m) => `${m.muscleGroup}${m.effectiveSets}组`).join('、');
    const lagging = summaries.filter((m) => m.effectiveSets < 10).map((m) => m.muscleGroup);

    const historyMap = buildExerciseHistoryMap(allWorkouts);
    const topLifts = Array.from(historyMap.values())
      .filter((h) => h.bestEstimated1RmKg > 0)
      .sort((a, b) => b.bestEstimated1RmKg - a.bestEstimated1RmKg)
      .slice(0, 6)
      .map((h) => `${h.exerciseName}(上次${h.lastSummaryText}, 1RM≈${h.bestEstimated1RmKg}kg)`);

    return {
      weeklyMuscleSummaryText: summaryText,
      laggingLabel: lagging.length > 0 ? lagging.join('、') : '6大肌群均衡',
      historicalStrengthText: topLifts.length > 0 ? topLifts.join('；') : '暂无历史负重记录'
    };
  }, [allWorkouts, selectedDate]);

  const handleGenerate = async () => {
    if (!profile || generating || !aiReady) return;
    try {
      setGenerating(true);
      setErrorMessage(null);
      setSavedDayIndices({});
      const result = await generatePeriodizedSplitWithAi(settings.ai, {
        daysPerWeek,
        focusGoal,
        sessionMinutes,
        profile,
        weeklyMuscleSummaryText,
        historicalStrengthText
      });
      setPlan(result);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : '生成周期分化课表失败，请重试');
    } finally {
      setGenerating(false);
    }
  };

  const handleSaveSingleDay = async (day: AiSplitTemplateDay, idx: number) => {
    await workoutTemplateRepo.add({
      name: day.name,
      splitTag: day.splitTag || 'AI周期课表',
      defaultDurationMinutes: day.defaultDurationMinutes,
      exercises: day.exercises
    });
    setSavedDayIndices((prev) => ({ ...prev, [idx]: true }));
    onSaved(`已将「${day.name}」存入我的模板`);
  };

  const handleSaveAllDays = async () => {
    if (!plan || savingAll) return;
    try {
      setSavingAll(true);
      const nextSaved: Record<number, boolean> = { ...savedDayIndices };
      for (let i = 0; i < plan.days.length; i += 1) {
        if (nextSaved[i]) continue;
        const day = plan.days[i];
        await workoutTemplateRepo.add({
          name: day.name,
          splitTag: day.splitTag || 'AI周期课表',
          defaultDurationMinutes: day.defaultDurationMinutes,
          exercises: day.exercises
        });
        nextSaved[i] = true;
      }
      setSavedDayIndices(nextSaved);
      onSaved(`已将整套 ${plan.days.length} 天周期课表全部存入「我的模板」`);
    } finally {
      setSavingAll(false);
    }
  };

  const allDaysSaved =
    plan !== null && plan.days.length > 0 && plan.days.every((_, idx) => Boolean(savedDayIndices[idx]));

  return (
    <section className="rounded-2xl bg-white border border-indigo-200/80 shadow-sm overflow-hidden">
      {/* Compact Collapsible Header */}
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        className="w-full px-4 py-3.5 flex flex-wrap items-center justify-between gap-2 text-left hover:bg-indigo-50/40 transition cursor-pointer"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 shrink-0">
            <Sparkles className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <h3 className="text-xs sm:text-sm font-bold text-slate-900">
                AI 弱项诊断与周期分化课表生成器
              </h3>
              {profile?.activePhase && (
                <span className="rounded-full bg-indigo-50 border border-indigo-200/80 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                  {PHASE_TYPE_META[profile.activePhase.type].shortBadge}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500 truncate">
              自动结合伤病记忆、可用器械与历史 1RM 配重，一键生成整套 2~5 天模板存入「我的模板」
            </p>
          </div>
        </div>

        <span className="shrink-0 inline-flex items-center gap-1 rounded-xl border border-indigo-200 bg-indigo-50/70 px-3 py-1.5 text-xs font-semibold text-indigo-700">
          <span>{expanded ? '收起' : '展开定制课表'}</span>
          {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </span>
      </button>

      {expanded && (
        <div className="border-t border-indigo-100 p-4 sm:p-5 bg-slate-50/40 space-y-4">
          {!aiReady ? (
            <div className="rounded-xl border border-slate-200 bg-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-slate-600 leading-relaxed">
                配置你的 AI API Key（DeepSeek / 通义千问 / Gemini 均可）后，即可基于历史 1RM 与伤病记忆一键生成整套多天周期分化课表并批量存入「我的模板」。
              </div>
              <button
                type="button"
                onClick={onOpenSettings}
                className="shrink-0 inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 px-3.5 py-2 text-xs font-semibold text-white transition cursor-pointer"
              >
                <Settings className="h-3.5 w-3.5" />
                去配置 AI Key
              </button>
            </div>
          ) : (
            <>
              {/* Auto-Detected Context Strip */}
              <div className="rounded-xl border border-indigo-200/70 bg-indigo-50/60 px-3.5 py-2.5 text-[11px] text-indigo-900 space-y-1">
                <div>
                  <strong>自动关联上下文：</strong>本周待补齐肌群（{laggingLabel}）
                  {profile?.coachMemory?.equipment ? ` · 器械：${profile.coachMemory.equipment}` : ''}
                  {profile?.coachMemory?.injuries ? ` · 避开伤病：${profile.coachMemory.injuries}` : ''}
                </div>
              </div>

              {/* Frequency & Duration */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700">每周训练频率</label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {FREQUENCY_OPTIONS.map((opt) => (
                      <button
                        key={opt.days}
                        type="button"
                        onClick={() => setDaysPerWeek(opt.days)}
                        className={`rounded-xl border py-2 text-xs font-semibold transition cursor-pointer ${
                          daysPerWeek === opt.days
                            ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700">单次训练时长</label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {DURATION_OPTIONS.map((mins) => (
                      <button
                        key={mins}
                        type="button"
                        onClick={() => setSessionMinutes(mins)}
                        className={`rounded-xl border py-2 text-xs font-semibold tabular-nums transition cursor-pointer ${
                          sessionMinutes === mins
                            ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {mins} 分钟
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Focus Presets + Custom Focus */}
              <div className="space-y-2">
                <label htmlFor="ai-split-focus" className="block text-xs font-semibold text-slate-700">
                  重点强化方向 / 弱项部位
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {FOCUS_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setFocusGoal(preset)}
                      className={`rounded-full border px-3 py-1 text-[11px] font-medium transition cursor-pointer ${
                        focusGoal === preset
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-white text-slate-600 border-slate-200 hover:border-indigo-300'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
                <input
                  id="ai-split-focus"
                  type="text"
                  value={focusGoal}
                  onChange={(e) => setFocusGoal(e.target.value)}
                  placeholder="也可以直接补充自定义需求，例如：只用哑铃、重点强化三角肌中束和下腹..."
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              {errorMessage && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{errorMessage}</span>
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={generating || !profile}
                  onClick={() => void handleGenerate()}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-sm shadow-indigo-600/20 transition cursor-pointer"
                >
                  {generating ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      正在结合历史 1RM 与弱项编排 {daysPerWeek} 天课表...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      AI 生成 {daysPerWeek} 天周期分化课表
                    </>
                  )}
                </button>
              </div>

              {/* Generated Multi-Day Program Result */}
              {plan && (
                <div className="space-y-3 pt-2 border-t border-indigo-100">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-xl bg-white border border-indigo-200 p-3.5">
                    <div className="space-y-0.5">
                      <h4 className="text-sm font-bold text-slate-900">{plan.programTitle}</h4>
                      <p className="text-xs text-slate-500">{plan.periodizationNote}</p>
                    </div>
                    <button
                      type="button"
                      disabled={savingAll || allDaysSaved}
                      onClick={() => void handleSaveAllDays()}
                      className={`shrink-0 inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
                        allDaysSaved
                          ? 'bg-emerald-100 text-emerald-800 cursor-default'
                          : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs'
                      }`}
                    >
                      {allDaysSaved ? (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          全部 {plan.days.length} 天已存入「我的模板」
                        </>
                      ) : (
                        <>
                          <BookmarkPlus className="h-3.5 w-3.5" />
                          {savingAll
                            ? '正在批量保存...'
                            : `一键将全部 ${plan.days.length} 天存入「我的模板」`}
                        </>
                      )}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {plan.days.map((day, idx) => {
                      const saved = Boolean(savedDayIndices[idx]);
                      const totalSets = day.exercises.reduce((sum, e) => sum + e.defaultSets, 0);
                      return (
                        <div
                          key={`${day.name}-${idx}`}
                          className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2.5 flex flex-col justify-between"
                        >
                          <div className="space-y-2">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="text-sm font-bold text-slate-900">{day.name}</div>
                                <p className="text-[11px] text-slate-500 mt-0.5">{day.focusNote}</p>
                              </div>
                              <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 tabular-nums shrink-0">
                                <Clock className="h-3 w-3" />
                                {day.defaultDurationMinutes}分 · {totalSets}组
                              </span>
                            </div>

                            <ul className="space-y-1 text-xs text-slate-700 tabular-nums">
                              {day.exercises.map((ex, exIdx) => (
                                <li
                                  key={`${ex.name}-${exIdx}`}
                                  className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5"
                                >
                                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-800 truncate">
                                    <Dumbbell className="h-3 w-3 text-indigo-500 shrink-0" />
                                    {ex.name}
                                  </span>
                                  <span className="text-[11px] text-slate-600 shrink-0">
                                    {ex.defaultWeightKg > 0 ? `${ex.defaultWeightKg}kg · ` : '自重 · '}
                                    {ex.defaultSets}×{ex.defaultReps}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          </div>

                          <div className="flex items-center gap-2 pt-1.5 border-t border-slate-100">
                            <button
                              type="button"
                              onClick={() =>
                                onLoadTemplate({
                                  name: day.name,
                                  splitTag: day.splitTag,
                                  defaultDurationMinutes: day.defaultDurationMinutes,
                                  exercises: day.exercises
                                })
                              }
                              className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-2.5 py-1.5 text-xs font-semibold text-white transition cursor-pointer"
                            >
                              <Play className="h-3 w-3" />
                              载入今日训练
                            </button>
                            <button
                              type="button"
                              disabled={saved}
                              onClick={() => void handleSaveSingleDay(day, idx)}
                              className={`inline-flex items-center justify-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                                saved
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700 cursor-default'
                                  : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700'
                              }`}
                            >
                              {saved ? (
                                <>
                                  <Check className="h-3 w-3" />
                                  已存模板
                                </>
                              ) : (
                                <>
                                  <BookmarkPlus className="h-3 w-3" />
                                  存为模板
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
