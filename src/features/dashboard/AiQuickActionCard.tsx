import { useMemo, useState, type FormEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertCircle,
  Check,
  Droplets,
  Dumbbell,
  Loader2,
  Moon,
  Scale,
  Settings,
  Sparkles,
  Utensils,
  X,
  Zap
} from 'lucide-react';
import {
  generateDailyBriefingStream,
  parseUniversalQuickLogWithAi
} from '../../ai/aiClient';
import { compileAthleteStateSnapshot } from '../../ai/coachContext';
import type { AiQuickLogBundle } from '../../ai/schemas';
import {
  bodyMeasurementRepo,
  dailyStatusRepo,
  mealRepo,
  profileRepo,
  weightRepo,
  workoutRepo
} from '../../db/database';
import {
  calculateMetCalories,
  calculateStrengthVolumeKg,
  summarizeDailyEnergy
} from '../../domain/energy';
import { hasValidAiKey, useSettingsStore } from '../../settings/settingsStore';
import type { CarbDayType, MealType, UserProfile } from '../../types/models';
import { getTodayDateStr, shiftDateStr } from '../../utils/date';

export interface AiQuickActionCardProps {
  selectedDate: string;
  profile: UserProfile;
  onOpenSettings: () => void;
}

const MEAL_TYPE_NAMES: Record<MealType, string> = {
  breakfast: '早餐',
  lunch: '午餐',
  dinner: '晚餐',
  snack: '加餐'
};

export function AiQuickActionCard({
  selectedDate,
  profile,
  onOpenSettings
}: AiQuickActionCardProps) {
  const settings = useSettingsStore((state) => state.settings);
  const aiReady = hasValidAiKey(settings.ai);

  const [quickInput, setQuickInput] = useState('');
  const [parsing, setParsing] = useState(false);
  const [bundle, setBundle] = useState<AiQuickLogBundle | null>(null);
  const [committing, setCommitting] = useState(false);
  const [toastNotice, setToastNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Briefing state
  const [briefingMode, setBriefingMode] = useState<'pre_workout' | 'evening_wrap' | null>(null);
  const [briefingLoading, setBriefingLoading] = useState(false);
  const [briefingText, setBriefingText] = useState('');

  // Telemetry queries (used when briefing is triggered)
  const start14d = shiftDateStr(selectedDate, -13);
  const dailyMeals =
    useLiveQuery(() => mealRepo.listByDate(selectedDate), [selectedDate]) ?? [];
  const dailyWorkouts =
    useLiveQuery(() => workoutRepo.listByDate(selectedDate), [selectedDate]) ?? [];
  const dailyStatus = useLiveQuery(() => dailyStatusRepo.getByDate(selectedDate), [selectedDate]);
  const recentWeights = useLiveQuery(() => weightRepo.listRecent(30), []) ?? [];
  const recentMeals14d =
    useLiveQuery(() => mealRepo.listRange(start14d, selectedDate), [start14d, selectedDate]) ?? [];
  const allWorkouts = useLiveQuery(() => workoutRepo.listAllActive(), []) ?? [];
  const measurements = useLiveQuery(() => bodyMeasurementRepo.listAllActive(), []) ?? [];

  const effectiveCarbDayType: CarbDayType = profile.enableCarbCycle
    ? (dailyStatus?.carbDayType ?? 'standard')
    : 'standard';

  const summary = useMemo(
    () => summarizeDailyEnergy(profile, dailyMeals, dailyWorkouts, effectiveCarbDayType),
    [profile, dailyMeals, dailyWorkouts, effectiveCarbDayType]
  );

  const athleteSnapshot = useMemo(
    () =>
      compileAthleteStateSnapshot({
        selectedDate,
        profile,
        dailySummary: summary,
        dailyMeals,
        dailyWorkouts,
        dailyStatus,
        recentWeights,
        recentMeals14d,
        allWorkouts,
        latestMeasurement: measurements.length > 0 ? measurements[measurements.length - 1] : undefined
      }),
    [
      selectedDate,
      profile,
      summary,
      dailyMeals,
      dailyWorkouts,
      dailyStatus,
      recentWeights,
      recentMeals14d,
      allWorkouts,
      measurements
    ]
  );

  // Offline-clean slim 1-line bar when no API key is configured
  if (!aiReady) {
    return (
      <section className="rounded-2xl bg-slate-50/90 border border-slate-200/80 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
          <span className="truncate">
            配置 AI Key 可解锁看板「一句话同时记饮食+运动+体重」与「⚡ 练前 / 🌙 晚间简报」
          </span>
        </div>
        <button
          type="button"
          onClick={onOpenSettings}
          className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:text-emerald-800 shrink-0 cursor-pointer"
        >
          <Settings className="h-3.5 w-3.5" />
          去配置
        </button>
      </section>
    );
  }

  const handleParseQuickLog = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (parsing || !quickInput.trim()) return;
    try {
      setParsing(true);
      setErrorMessage(null);
      setToastNotice(null);
      const parsed = await parseUniversalQuickLogWithAi(settings.ai, {
        text: quickInput.trim(),
        currentHour: new Date().getHours(),
        weightKg: profile.weightKg
      });
      setBundle(parsed);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : '一句话解析失败，请补充更清晰的描述');
    } finally {
      setParsing(false);
    }
  };

  const handleRemoveMealFromBundle = (idx: number) => {
    setBundle((prev) =>
      prev ? { ...prev, meals: prev.meals.filter((_, i) => i !== idx) } : null
    );
  };

  const handleRemoveWorkoutFromBundle = (idx: number) => {
    setBundle((prev) =>
      prev ? { ...prev, workouts: prev.workouts.filter((_, i) => i !== idx) } : null
    );
  };

  const handleClearWaterFromBundle = () => {
    setBundle((prev) => (prev ? { ...prev, waterDeltaMl: 0 } : null));
  };

  const handleClearWeightFromBundle = () => {
    setBundle((prev) => (prev ? { ...prev, weightKg: undefined } : null));
  };

  const bundleHasItems = Boolean(
    bundle &&
      (bundle.meals.length > 0 ||
        bundle.workouts.length > 0 ||
        bundle.waterDeltaMl > 0 ||
        bundle.weightKg !== undefined)
  );

  const handleCommitBundle = async () => {
    if (!bundle || !bundleHasItems || committing) return;
    try {
      setCommitting(true);
      setErrorMessage(null);
      const summaryParts: string[] = [];

      for (const meal of bundle.meals) {
        await mealRepo.add({
          date: selectedDate,
          mealType: meal.mealType,
          timingTag: meal.timingTag,
          title: meal.title,
          portionNote: meal.portionNote,
          calories: Math.round(meal.calories),
          proteinG: Math.round(meal.proteinG * 10) / 10,
          carbsG: Math.round(meal.carbsG * 10) / 10,
          fatG: Math.round(meal.fatG * 10) / 10,
          fiberG: Math.round((meal.fiberG ?? 0) * 10) / 10,
          sodiumMg: Math.round(meal.sodiumMg ?? 0),
          potassiumMg: Math.round(meal.potassiumMg ?? 0),
          items: meal.items ?? [],
          source: 'ai'
        });
      }
      if (bundle.meals.length > 0) summaryParts.push(`${bundle.meals.length} 笔饮食`);

      for (const w of bundle.workouts) {
        const caloriesBurned = calculateMetCalories(
          w.metValue,
          profile.weightKg,
          w.durationMinutes
        );
        const totalVolumeKg =
          w.category === 'strength' ? calculateStrengthVolumeKg(w.exercises) : 0;
        await workoutRepo.add({
          date: selectedDate,
          category: w.category,
          title: w.title,
          durationMinutes: w.durationMinutes,
          metValue: w.metValue,
          caloriesBurned,
          isManualCalories: false,
          totalVolumeKg,
          exercises: w.exercises
        });
      }
      if (bundle.workouts.length > 0) summaryParts.push(`${bundle.workouts.length} 项运动`);

      if (bundle.waterDeltaMl > 0) {
        await dailyStatusRepo.addWater(selectedDate, bundle.waterDeltaMl);
        summaryParts.push(`+${bundle.waterDeltaMl}ml 饮水`);
      }

      if (bundle.weightKg !== undefined) {
        const wKg = Math.round(bundle.weightKg * 10) / 10;
        await weightRepo.upsertByDate(selectedDate, wKg);
        if (selectedDate === getTodayDateStr()) {
          await profileRepo.patch({ weightKg: wKg });
        }
        summaryParts.push(`体重 ${wKg}kg`);
      }

      setBundle(null);
      setQuickInput('');
      setToastNotice(`已一键写入：${summaryParts.join(' · ')}`);
      window.setTimeout(() => setToastNotice(null), 3500);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : '写入账本失败，请重试');
    } finally {
      setCommitting(false);
    }
  };

  const handleRunBriefing = async (mode: 'pre_workout' | 'evening_wrap') => {
    if (briefingLoading) return;
    try {
      setBriefingMode(mode);
      setBriefingLoading(true);
      setBriefingText('');
      setErrorMessage(null);
      const finalText = await generateDailyBriefingStream(settings.ai, {
        mode,
        currentHour: new Date().getHours(),
        athleteSnapshot,
        onPreviewDelta: (partial) => setBriefingText(partial)
      });
      setBriefingText(finalText);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : '生成智能简报失败，请重试');
      setBriefingMode(null);
    } finally {
      setBriefingLoading(false);
    }
  };

  return (
    <section className="rounded-2xl bg-white border border-emerald-200/80 shadow-sm p-3.5 sm:p-4 space-y-3">
      {/* 1-Sentence Universal Quick Logger Form */}
      <form onSubmit={handleParseQuickLog} className="flex items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <Sparkles className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-emerald-600" />
          <input
            type="text"
            value={quickInput}
            onChange={(e) => setQuickInput(e.target.value)}
            disabled={parsing}
            placeholder="一句话万能快记：如“午饭180g生鸡胸和一碗饭，卧推80kg 4x8，喝水500ml，体重73.6kg”"
            className="w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-9 pr-3 py-2 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 disabled:opacity-60"
          />
        </div>
        <button
          type="submit"
          disabled={parsing || !quickInput.trim()}
          className="shrink-0 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white transition cursor-pointer disabled:cursor-not-allowed"
        >
          {parsing ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              识别中
            </>
          ) : (
            'AI 快记'
          )}
        </button>
      </form>

      {/* 1-Tap Contextual Briefings */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={briefingLoading}
            onClick={() => void handleRunBriefing('pre_workout')}
            className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-semibold transition cursor-pointer disabled:opacity-50 ${
              briefingMode === 'pre_workout'
                ? 'border-amber-400 bg-amber-100 text-amber-900'
                : 'border-amber-200/80 bg-amber-50/70 text-amber-800 hover:bg-amber-100/80'
            }`}
          >
            <Zap className="h-3.5 w-3.5 text-amber-600" />
            练前战备简报
          </button>

          <button
            type="button"
            disabled={briefingLoading}
            onClick={() => void handleRunBriefing('evening_wrap')}
            className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-semibold transition cursor-pointer disabled:opacity-50 ${
              briefingMode === 'evening_wrap'
                ? 'border-indigo-400 bg-indigo-100 text-indigo-900'
                : 'border-indigo-200/80 bg-indigo-50/70 text-indigo-800 hover:bg-indigo-100/80'
            }`}
          >
            <Moon className="h-3.5 w-3.5 text-indigo-600" />
            晚间营养收口
          </button>
        </div>

        <span className="text-[11px] text-slate-400">
          支持系统输入法语音转文字直录
        </span>
      </div>

      {toastNotice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 flex items-center gap-1.5">
          <Check className="h-4 w-4 text-emerald-600 shrink-0" />
          <span>{toastNotice}</span>
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 flex items-start gap-2"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Parsed Quick Log Confirmation Preview */}
      {bundle && bundleHasItems && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-emerald-900">
              ✅ {bundle.summaryNote}
            </span>
            <button
              type="button"
              onClick={() => setBundle(null)}
              className="text-xs text-slate-500 hover:text-slate-700 cursor-pointer"
            >
              取消
            </button>
          </div>

          <div className="space-y-1.5">
            {bundle.meals.map((meal, idx) => (
              <div
                key={`qm-${idx}`}
                className="flex items-center justify-between gap-2 rounded-lg bg-white border border-emerald-200/70 px-3 py-2 text-xs tabular-nums"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Utensils className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                  <div className="min-w-0">
                    <span className="font-semibold text-slate-900">
                      [{MEAL_TYPE_NAMES[meal.mealType]}] {meal.title}
                    </span>
                    <span className="ml-1.5 text-slate-500">
                      {Math.round(meal.calories)}kcal · 蛋{meal.proteinG}g 碳{meal.carbsG}g 脂{meal.fatG}g
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleRemoveMealFromBundle(idx)}
                  aria-label="移除该饮食"
                  className="text-slate-400 hover:text-rose-600 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}

            {bundle.workouts.map((w, idx) => {
              const estKcal = calculateMetCalories(w.metValue, profile.weightKg, w.durationMinutes);
              const vol = w.category === 'strength' ? calculateStrengthVolumeKg(w.exercises) : 0;
              return (
                <div
                  key={`qw-${idx}`}
                  className="flex items-center justify-between gap-2 rounded-lg bg-white border border-sky-200/70 px-3 py-2 text-xs tabular-nums"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Dumbbell className="h-3.5 w-3.5 text-sky-600 shrink-0" />
                    <div className="min-w-0">
                      <span className="font-semibold text-slate-900">{w.title}</span>
                      <span className="ml-1.5 text-slate-500">
                        {w.durationMinutes}分钟 · -{estKcal}kcal
                        {vol > 0 ? ` · 容量${vol}kg` : ''}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveWorkoutFromBundle(idx)}
                    aria-label="移除该运动"
                    className="text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}

            {bundle.waterDeltaMl > 0 && (
              <div className="flex items-center justify-between gap-2 rounded-lg bg-white border border-cyan-200/70 px-3 py-2 text-xs tabular-nums">
                <span className="inline-flex items-center gap-2 font-semibold text-sky-800">
                  <Droplets className="h-3.5 w-3.5 text-sky-500" />
                  饮水打卡 +{bundle.waterDeltaMl} ml
                </span>
                <button
                  type="button"
                  onClick={handleClearWaterFromBundle}
                  aria-label="移除饮水"
                  className="text-slate-400 hover:text-rose-600 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {bundle.weightKg !== undefined && (
              <div className="flex items-center justify-between gap-2 rounded-lg bg-white border border-slate-200 px-3 py-2 text-xs tabular-nums">
                <span className="inline-flex items-center gap-2 font-semibold text-slate-800">
                  <Scale className="h-3.5 w-3.5 text-slate-600" />
                  体重记录 {bundle.weightKg} kg
                </span>
                <button
                  type="button"
                  onClick={handleClearWeightFromBundle}
                  aria-label="移除体重"
                  className="text-slate-400 hover:text-rose-600 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={committing}
            onClick={() => void handleCommitBundle()}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-xs transition cursor-pointer"
          >
            <Check className="h-4 w-4" />
            {committing ? '正在写入今日账本...' : '确认一键全部写入今日账本'}
          </button>
        </div>
      )}

      {/* Streaming Briefing Drawer */}
      {briefingMode && (
        <div
          className={`rounded-xl border p-3.5 space-y-2 ${
            briefingMode === 'pre_workout'
              ? 'border-amber-200 bg-amber-50/60'
              : 'border-indigo-200 bg-indigo-50/60'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className={`text-xs font-bold ${
                briefingMode === 'pre_workout' ? 'text-amber-900' : 'text-indigo-900'
              }`}
            >
              {briefingMode === 'pre_workout' ? '⚡ 练前战备简报' : '🌙 晚间营养收口简报'}
            </span>
            <button
              type="button"
              onClick={() => {
                setBriefingMode(null);
                setBriefingText('');
              }}
              className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              收起
            </button>
          </div>
          <div className="text-xs sm:text-sm leading-relaxed text-slate-800 whitespace-pre-wrap">
            {briefingText || '正在结合今日实时营养、睡眠恢复与本周肌群组数生成简报...'}
            {briefingLoading && (
              <span className="inline-block ml-1 h-3 w-1.5 align-middle bg-emerald-500 animate-pulse rounded-xs" />
            )}
          </div>
        </div>
      )}
    </section>
  );
}
