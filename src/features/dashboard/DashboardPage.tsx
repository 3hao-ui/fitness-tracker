import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Droplets,
  Dumbbell,
  Flame,
  Plus,
  RefreshCw,
  Scale,
  Trash2,
  Utensils
} from 'lucide-react';
import type { AppTab } from '../../App';
import {
  dailyStatusRepo,
  mealRepo,
  profileRepo,
  weightRepo,
  workoutRepo
} from '../../db/database';
import { CARB_DAY_OPTIONS } from '../../domain/carbCycle';
import { summarizeDailyEnergy } from '../../domain/energy';
import type {
  CarbDayType,
  MealSource,
  MealType,
  UserProfile,
  WorkoutTimingTag
} from '../../types/models';
import { formatDisplayDate, getTodayDateStr, shiftDateStr } from '../../utils/date';
import { AiQuickActionCard } from './AiQuickActionCard';
import { BodyCompositionCard } from './BodyCompositionCard';
import { PhaseTrackerCard } from './PhaseTrackerCard';
import { RecoveryAndSupplementsPanel } from './RecoveryAndSupplementsPanel';
import { TrendChartsCard } from './TrendChartsCard';

export interface DashboardPageProps {
  selectedDate: string;
  onChangeDate: (date: string) => void;
  profile: UserProfile;
  onNavigate: (tab: AppTab, subAction?: string) => void;
}

const MEAL_TYPE_LABELS: Record<MealType, string> = {
  breakfast: '早餐',
  lunch: '午餐',
  dinner: '晚餐',
  snack: '加餐'
};

const MEAL_TYPE_STYLES: Record<MealType, string> = {
  breakfast: 'bg-amber-50 text-amber-700 border-amber-200/70',
  lunch: 'bg-emerald-50 text-emerald-700 border-emerald-200/70',
  dinner: 'bg-sky-50 text-sky-700 border-sky-200/70',
  snack: 'bg-violet-50 text-violet-700 border-violet-200/70'
};

const MEAL_SOURCE_LABELS: Record<MealSource, string> = {
  ai: 'AI',
  preset: '食物库',
  favorite: '常吃',
  manual: '手动',
  recipe: '推荐食谱'
};

const WORKOUT_TIMING_BADGES: Record<
  Exclude<WorkoutTimingTag, 'regular'>,
  { label: string; className: string }
> = {
  pre_workout: {
    label: '⚡ 练前餐',
    className: 'bg-amber-50 text-amber-700 border-amber-200/80'
  },
  post_workout: {
    label: '💪 练后黄金窗',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200/80'
  },
  before_bed: {
    label: '🌙 睡前餐',
    className: 'bg-indigo-50 text-indigo-700 border-indigo-200/80'
  }
};

const CARB_DAY_META: Record<
  CarbDayType,
  { badgeText: string; badgeClass: string; activePillClass: string }
> = {
  standard: {
    badgeText: '标准基准 · 按档案执行',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200/70',
    activePillClass: 'bg-slate-900 text-white shadow-sm'
  },
  high: {
    badgeText: '🔥 高碳日 · 碳水+35% / 脂肪-25%',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200/80',
    activePillClass: 'bg-amber-500 text-white shadow-sm shadow-amber-500/20'
  },
  medium: {
    badgeText: '⚡ 中碳日 · 常规训练均衡',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200/80',
    activePillClass: 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/20'
  },
  low: {
    badgeText: '💧 低碳日 · 蛋白+8% / 碳水-45%',
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-200/80',
    activePillClass: 'bg-sky-600 text-white shadow-sm shadow-sky-600/20'
  }
};

const WATER_QUICK_DELTAS: Array<{ delta: number; label: string }> = [
  { delta: 250, label: '+250ml' },
  { delta: 500, label: '+500ml' },
  { delta: 1000, label: '+1000ml' },
  { delta: -250, label: '-250ml' }
];

interface MacroBarProps {
  label: string;
  current: number;
  target: number;
  barClassName: string;
  dotClassName: string;
}

function MacroProgressRow({
  label,
  current,
  target,
  barClassName,
  dotClassName
}: MacroBarProps) {
  const safeTarget = Math.max(1, target);
  const ratio = Math.min(100, Math.round((current / safeTarget) * 100));
  const diff = Math.round((target - current) * 10) / 10;
  const isOver = diff < 0;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-1.5 font-medium text-slate-700">
          <span className={`h-2 w-2 rounded-full ${dotClassName}`} />
          <span>{label}</span>
        </div>
        <span
          className={`rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums ${
            isOver
              ? 'bg-rose-50 text-rose-700'
              : diff === 0
                ? 'bg-emerald-50 text-emerald-700'
                : 'bg-slate-100 text-slate-600'
          }`}
        >
          {isOver ? `超出 ${Math.abs(diff)} g` : diff === 0 ? '刚好达标' : `还差 ${diff} g`}
        </span>
      </div>

      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
        <div
          className={`h-full rounded-full transition-all duration-300 ${
            isOver ? 'bg-rose-500' : barClassName
          }`}
          style={{ width: `${ratio}%` }}
        />
      </div>

      <div className="flex items-center justify-between text-xs tabular-nums">
        <span className="font-semibold text-slate-800">
          {current} <span className="font-normal text-slate-400">/ {target} g</span>
        </span>
        <span className="text-slate-400">{Math.round((current / safeTarget) * 100)}%</span>
      </div>
    </div>
  );
}

export function DashboardPage({
  selectedDate,
  onChangeDate,
  profile,
  onNavigate
}: DashboardPageProps) {
  const meals = useLiveQuery(() => mealRepo.listByDate(selectedDate), [selectedDate]) ?? [];
  const workouts = useLiveQuery(() => workoutRepo.listByDate(selectedDate), [selectedDate]) ?? [];
  const recentWeights = useLiveQuery(() => weightRepo.listRecent(30), []) ?? [];
  const dailyStatus = useLiveQuery(() => dailyStatusRepo.getByDate(selectedDate), [selectedDate]);

  const carbCycleEnabled = Boolean(profile.enableCarbCycle);
  const effectiveCarbDayType: CarbDayType = carbCycleEnabled
    ? (dailyStatus?.carbDayType ?? 'standard')
    : 'standard';
  const waterMl = dailyStatus?.waterMl ?? 0;

  const summary = useMemo(
    () => summarizeDailyEnergy(profile, meals, workouts, effectiveCarbDayType),
    [profile, meals, workouts, effectiveCarbDayType]
  );

  const handleToggleCarbCycle = async (enabled: boolean) => {
    await profileRepo.save({
      gender: profile.gender,
      age: profile.age,
      heightCm: profile.heightCm,
      weightKg: profile.weightKg,
      activityLevel: profile.activityLevel,
      goalType: profile.goalType,
      targetCalories: profile.targetCalories,
      targetProteinG: profile.targetProteinG,
      targetCarbsG: profile.targetCarbsG,
      targetFatG: profile.targetFatG,
      targetSodiumMg: profile.targetSodiumMg,
      targetPotassiumMg: profile.targetPotassiumMg,
      targetWaterMl: profile.targetWaterMl,
      includeWorkoutInBudget: profile.includeWorkoutInBudget,
      enableCarbCycle: enabled
    });
    if (!enabled) {
      await dailyStatusRepo.setCarbDayType(selectedDate, 'standard');
    }
  };

  const todayStr = getTodayDateStr();
  const isToday = selectedDate === todayStr;

  const selectedDateWeight = useMemo(
    () => recentWeights.find((item) => item.date === selectedDate),
    [recentWeights, selectedDate]
  );
  const latestWeight = recentWeights[recentWeights.length - 1];
  const defaultWeightValue = selectedDateWeight?.weightKg ?? latestWeight?.weightKg ?? profile.weightKg;

  const [weightInput, setWeightInput] = useState(String(defaultWeightValue));
  const [savingWeight, setSavingWeight] = useState(false);
  const [weightSavedNotice, setWeightSavedNotice] = useState(false);

  useEffect(() => {
    setWeightInput(String(defaultWeightValue));
  }, [defaultWeightValue, selectedDate]);

  useEffect(() => {
    if (!weightSavedNotice) return undefined;
    const timer = window.setTimeout(() => setWeightSavedNotice(false), 2200);
    return () => window.clearTimeout(timer);
  }, [weightSavedNotice]);

  const handleSaveWeight = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const numeric = Math.round(Number(weightInput) * 10) / 10;
    if (!Number.isFinite(numeric) || numeric < 20 || numeric > 300) {
      return;
    }

    try {
      setSavingWeight(true);
      await weightRepo.upsertByDate(selectedDate, numeric);
      if (selectedDate === getTodayDateStr()) {
        await profileRepo.save({
          gender: profile.gender,
          age: profile.age,
          heightCm: profile.heightCm,
          weightKg: numeric,
          activityLevel: profile.activityLevel,
          goalType: profile.goalType,
          targetCalories: profile.targetCalories,
          targetProteinG: profile.targetProteinG,
          targetCarbsG: profile.targetCarbsG,
          targetFatG: profile.targetFatG,
          targetSodiumMg: profile.targetSodiumMg,
          targetPotassiumMg: profile.targetPotassiumMg,
          targetWaterMl: profile.targetWaterMl,
          includeWorkoutInBudget: profile.includeWorkoutInBudget,
          enableCarbCycle: profile.enableCarbCycle
        });
      }
      setWeightSavedNotice(true);
    } finally {
      setSavingWeight(false);
    }
  };

  const isOverBudget = summary.remainingCalories < 0;
  const targetSodiumMg = summary.effectiveTargetSodiumMg;
  const safeTargetSodiumMg = Math.max(1, targetSodiumMg);
  const sodiumRatio = Math.min(100, Math.round((summary.sodiumMg / safeTargetSodiumMg) * 100));
  const isSodiumOver = summary.sodiumMg > targetSodiumMg;
  const hasDynamicSodium =
    summary.workoutSodiumBonusMg > 0 || summary.carbCycleSodiumDeltaMg !== 0;

  const targetPotassiumMg = summary.targetPotassiumMg;
  const safeTargetPotassiumMg = Math.max(1, targetPotassiumMg);
  const potassiumPercent = Math.round((summary.potassiumMg / safeTargetPotassiumMg) * 100);
  const potassiumRatio = Math.min(100, potassiumPercent);
  const isPotassiumMet = summary.potassiumMg >= targetPotassiumMg;
  const remainingPotassiumMg = Math.max(0, targetPotassiumMg - summary.potassiumMg);

  const safeTargetFiberG = Math.max(1, summary.targetFiberG);
  const fiberPercent = Math.round((summary.fiberG / safeTargetFiberG) * 100);
  const fiberBarWidth = Math.min(100, fiberPercent);
  const isFiberMet = summary.fiberG >= summary.targetFiberG;
  const remainingFiberG = Math.max(0, Math.round((summary.targetFiberG - summary.fiberG) * 10) / 10);

  const targetWaterMl = summary.effectiveTargetWaterMl;
  const waterDynamicDeltaMl = summary.effectiveTargetWaterMl - summary.baseTargetWaterMl;
  const safeTargetWaterMl = Math.max(1, targetWaterMl);
  const waterPercent = Math.round((waterMl / safeTargetWaterMl) * 100);
  const waterBarWidth = Math.min(100, waterPercent);
  const isWaterGoalReached = waterMl >= targetWaterMl;
  const activeCarbMeta = CARB_DAY_META[effectiveCarbDayType];

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* 1. Date Switcher Bar */}
      <div className="flex items-center justify-between gap-2 rounded-2xl bg-white border border-slate-200/70 shadow-sm px-2.5 py-2">
        <button
          type="button"
          onClick={() => onChangeDate(shiftDateStr(selectedDate, -1))}
          aria-label="前一天"
          className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition cursor-pointer"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>

        <button
          type="button"
          onClick={() => {
            if (!isToday) {
              onChangeDate(todayStr);
            }
          }}
          className={`flex items-center gap-2 rounded-xl px-3 py-1.5 text-sm sm:text-base font-semibold transition ${
            isToday
              ? 'text-slate-900 cursor-default'
              : 'text-emerald-700 hover:bg-emerald-50 cursor-pointer'
          }`}
          title={isToday ? '当前已是今天' : '点击回到今天'}
        >
          <Calendar className="h-4 w-4 text-emerald-600 shrink-0" />
          <span className="tabular-nums">{formatDisplayDate(selectedDate)}</span>
          {!isToday && (
            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
              回今天
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => onChangeDate(shiftDateStr(selectedDate, 1))}
          aria-label="后一天"
          className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition cursor-pointer"
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>

      {/* 1.2. Multi-Month Periodization Phase Manager (100% Offline + AI Synced) */}
      <PhaseTrackerCard selectedDate={selectedDate} profile={profile} />

      {/* 1.3. AI Batch 2 Upgrade 7: Universal 1-Sentence Quick Logger & Pre-Workout/Evening Briefings */}
      <AiQuickActionCard
        selectedDate={selectedDate}
        profile={profile}
        onOpenSettings={() => onNavigate('coach', 'settings')}
      />

      {/* 1.5. Carb-Cycling Day Mode Switcher Bar (Opt-in only) */}
      {carbCycleEnabled && (
        <section className="rounded-2xl bg-white border border-slate-200/70 shadow-sm p-3 sm:px-4 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <div className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-slate-800 shrink-0">
              <RefreshCw className="h-3.5 w-3.5 text-emerald-600" />
              <span>今日碳循环模式</span>
            </div>
            <span
              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${activeCarbMeta.badgeClass}`}
            >
              {activeCarbMeta.badgeText}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 shrink-0">
            <div
              role="group"
              aria-label="今日碳循环模式切换"
              className="grid grid-cols-4 sm:flex sm:items-center gap-1.5 flex-1 sm:flex-initial"
            >
              {CARB_DAY_OPTIONS.map((opt) => {
                const selected = effectiveCarbDayType === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => void dailyStatusRepo.setCarbDayType(selectedDate, opt.id)}
                    title={opt.description}
                    className={`rounded-xl px-2.5 py-1.5 text-xs font-semibold transition whitespace-nowrap cursor-pointer ${
                      selected
                        ? CARB_DAY_META[opt.id].activePillClass
                        : 'bg-slate-100/90 text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                    }`}
                  >
                    {opt.shortLabel}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => void handleToggleCarbCycle(false)}
              title="关闭碳循环进阶模式并恢复标准目标"
              className="rounded-lg px-2 py-1 text-[11px] font-medium text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition whitespace-nowrap cursor-pointer"
            >
              关闭
            </button>
          </div>
        </section>
      )}

      {/* 2. Hero Energy Budget Card */}
      <section
        className={`relative overflow-hidden rounded-2xl p-5 sm:p-6 text-white shadow-md transition-colors ${
          isOverBudget
            ? 'bg-gradient-to-br from-rose-500 via-rose-600 to-amber-600 shadow-rose-500/20'
            : 'bg-gradient-to-br from-emerald-500 via-emerald-600 to-teal-600 shadow-emerald-600/20'
        }`}
      >
        {/* Decorative subtle glow */}
        <div className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-white/10 blur-2xl" />

        <div className="relative flex flex-col gap-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-white/90">
                <Flame className="h-4 w-4" />
                <span>{isOverBudget ? '今日已超出预算' : '今日剩余可吃'}</span>
              </div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-4xl sm:text-5xl font-extrabold tracking-tight tabular-nums">
                  {Math.abs(summary.remainingCalories)}
                </span>
                <span className="text-sm sm:text-base font-medium text-white/85">kcal</span>
              </div>
            </div>

            <div className="rounded-xl bg-white/15 backdrop-blur-sm px-3 py-1.5 text-right text-xs">
              <div className="text-white/80">净热量{summary.netDeficit >= 0 ? '缺口' : '盈余'}</div>
              <div className="mt-0.5 text-sm font-bold tabular-nums">
                {Math.abs(summary.netDeficit)} kcal
              </div>
            </div>
          </div>

          {/* 3 Breakdown Pills */}
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            <div className="rounded-xl bg-white/15 backdrop-blur-sm px-3 py-2.5">
              <div className="flex flex-wrap items-center gap-1 text-[11px] sm:text-xs text-white/80">
                <span>目标基准</span>
                {effectiveCarbDayType !== 'standard' && (
                  <span className="rounded-full bg-white/20 px-1.5 py-0.5 text-[10px] font-semibold text-white leading-none">
                    {summary.effectiveTargets.shortLabel}
                  </span>
                )}
              </div>
              <div className="mt-0.5 text-base sm:text-lg font-bold tabular-nums">
                {summary.effectiveTargets.targetCalories}
                <span className="ml-0.5 text-[11px] font-normal text-white/80">kcal</span>
              </div>
            </div>
            <div className="rounded-xl bg-white/15 backdrop-blur-sm px-3 py-2.5">
              <div className="text-[11px] sm:text-xs text-white/80">已摄入 (-)</div>
              <div className="mt-0.5 text-base sm:text-lg font-bold tabular-nums">
                {summary.intakeCalories}
                <span className="ml-0.5 text-[11px] font-normal text-white/80">kcal</span>
              </div>
            </div>
            <div className="rounded-xl bg-white/15 backdrop-blur-sm px-3 py-2.5">
              <div className="text-[11px] sm:text-xs text-white/80">运动消耗 (+)</div>
              <div className="mt-0.5 text-base sm:text-lg font-bold tabular-nums">
                {summary.workoutCalories}
                <span className="ml-0.5 text-[11px] font-normal text-white/80">kcal</span>
              </div>
            </div>
          </div>

          {/* Bottom metabolism detail strip */}
          <div className="rounded-xl bg-black/15 px-3.5 py-2.5 text-xs text-white/90 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 tabular-nums">
            <span>
              今日预估总消耗 (基础代谢 {summary.bmr} + 日常 + 运动 = {summary.totalBurnedCalories}{' '}
              kcal)
            </span>
            <span className="font-semibold text-white">
              净热量{summary.netDeficit >= 0 ? '缺口' : '盈余'} {Math.abs(summary.netDeficit)} kcal
            </span>
          </div>
        </div>
      </section>

      {/* 3. Macros Card */}
      <section className="rounded-2xl bg-white border border-slate-200/70 shadow-sm p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2">
            <h2 className="text-sm sm:text-base font-semibold text-slate-900">三大营养素进度</h2>
            {effectiveCarbDayType !== 'standard' && (
              <span
                className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${activeCarbMeta.badgeClass}`}
              >
                {summary.effectiveTargets.shortLabel}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2.5">
            {!carbCycleEnabled && (
              <button
                type="button"
                onClick={() => void handleToggleCarbCycle(true)}
                className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50/90 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700 px-2.5 py-0.5 text-[11px] font-medium text-slate-500 transition cursor-pointer"
              >
                <RefreshCw className="h-3 w-3" />
                <span>进阶：开启碳循环</span>
              </button>
            )}
            <span className="text-xs text-slate-500 tabular-nums">
              当前总摄入 {summary.intakeCalories} kcal
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-5">
          <MacroProgressRow
            label="蛋白质"
            current={summary.proteinG}
            target={summary.effectiveTargets.targetProteinG}
            barClassName="bg-emerald-500"
            dotClassName="bg-emerald-500"
          />
          <MacroProgressRow
            label="碳水化合物"
            current={summary.carbsG}
            target={summary.effectiveTargets.targetCarbsG}
            barClassName="bg-amber-500"
            dotClassName="bg-amber-500"
          />
          <MacroProgressRow
            label="脂肪"
            current={summary.fatG}
            target={summary.effectiveTargets.targetFatG}
            barClassName="bg-rose-500"
            dotClassName="bg-rose-500"
          />
        </div>

        {/* Per-Meal Protein Leucine Synthesis Pulses (0.4 g/kg/meal) + Dietary Fiber Bar */}
        <div className="mt-4 border-t border-slate-100 pt-3.5 space-y-3">
          {/* 4-Slot Protein Synthesis Pulse Strip */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-medium text-slate-700">
                每餐蛋白合成脉冲 · 亮氨酸阈值 ≥ {summary.minPerMealProteinG}g/餐
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                  summary.mpsHitCount >= 3
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                已触发 {summary.mpsHitCount} / 4 餐
              </span>
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              {summary.mealProteinPulses.map((slot) => (
                <div
                  key={slot.mealType}
                  className={`rounded-xl border px-2 py-1.5 text-center tabular-nums transition ${
                    slot.hitThreshold
                      ? 'border-emerald-200 bg-emerald-50/80 text-emerald-800'
                      : slot.hasLoggedMeal
                        ? 'border-amber-200 bg-amber-50/60 text-amber-800'
                        : 'border-slate-200/70 bg-slate-50/60 text-slate-400'
                  }`}
                >
                  <div className="text-[11px] font-medium">
                    {slot.hitThreshold ? '⚡ ' : ''}
                    {slot.label}
                  </div>
                  <div className="text-xs font-bold mt-0.5">
                    {slot.hasLoggedMeal ? `${slot.proteinG}g` : '未记'}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Dietary Fiber Bar (ISSN 14g / 1000 kcal) */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1.5 font-medium text-slate-700">
                <span
                  className={`h-2 w-2 rounded-full ${
                    isFiberMet ? 'bg-emerald-500' : 'bg-lime-500'
                  }`}
                />
                <span>膳食纤维 · 饱腹感与肠道健康</span>
              </div>
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                  isFiberMet
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-lime-50 text-lime-800 border border-lime-200/70'
                }`}
              >
                {isFiberMet ? '已达标' : `还差 ${remainingFiberG} g`}
              </span>
            </div>

            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  isFiberMet ? 'bg-emerald-500' : 'bg-lime-500'
                }`}
                style={{ width: `${fiberBarWidth}%` }}
              />
            </div>

            <div className="flex items-center justify-between text-xs tabular-nums">
              <span className="font-semibold text-slate-800">
                已摄入 {summary.fiberG}{' '}
                <span className="font-normal text-slate-400">/ {summary.targetFiberG} g</span>
              </span>
              <span className="text-slate-400">{fiberPercent}%（按 14g/1000kcal）</span>
            </div>
          </div>
        </div>

        {/* Dedicated Sodium / Salt Tracking Row */}
        <div className="mt-4 border-t border-slate-100 pt-3.5 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5 font-medium text-slate-700">
              <span
                className={`h-2 w-2 rounded-full ${
                  isSodiumOver ? 'bg-rose-500' : 'bg-indigo-500'
                }`}
              />
              <span>钠摄入 · 血容量与控水</span>
            </div>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                isSodiumOver
                  ? 'bg-rose-50 text-rose-700 border border-rose-200/70'
                  : 'bg-indigo-50 text-indigo-700 border border-indigo-200/60'
              }`}
            >
              ≈ 折合食盐 {summary.equivalentSaltG} g
            </span>
          </div>

          <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                isSodiumOver ? 'bg-rose-500' : 'bg-indigo-500'
              }`}
              style={{ width: `${sodiumRatio}%` }}
            />
          </div>

          <div className="flex items-center justify-between text-xs tabular-nums">
            <span className="font-semibold text-slate-800">
              已摄入 {summary.sodiumMg}{' '}
              <span className="font-normal text-slate-400">/ {targetSodiumMg} mg</span>
            </span>
            <span className={isSodiumOver ? 'font-medium text-rose-600' : 'text-slate-400'}>
              {isSodiumOver
                ? `超出 ${summary.sodiumMg - targetSodiumMg} mg`
                : `${Math.round((summary.sodiumMg / safeTargetSodiumMg) * 100)}%`}
            </span>
          </div>

          {hasDynamicSodium && (
            <p className="text-[11px] font-medium text-indigo-700/90 tabular-nums">
              动态目标：基础 {summary.baseTargetSodiumMg}
              {summary.workoutSodiumBonusMg > 0
                ? ` + 运动排汗 ${summary.workoutSodiumBonusMg}`
                : ''}
              {summary.carbCycleSodiumDeltaMg !== 0
                ? ` ${summary.carbCycleSodiumDeltaMg > 0 ? '+' : '-'} 碳循环 ${Math.abs(summary.carbCycleSodiumDeltaMg)}`
                : ''}{' '}
              mg
            </p>
          )}

          {summary.carbElectrolyteTip && (
            <div
              className={`rounded-xl border px-2.5 py-1.5 text-[11px] font-medium leading-relaxed ${
                effectiveCarbDayType === 'high'
                  ? 'border-amber-200/80 bg-amber-50/80 text-amber-800'
                  : 'border-sky-200/80 bg-sky-50/80 text-sky-800'
              }`}
            >
              {summary.carbElectrolyteTip}
            </div>
          )}
        </div>

        {/* Dedicated Potassium Tracking Row + Live Na/K Balance Banner */}
        <div className="mt-3.5 border-t border-slate-100 pt-3.5 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5 font-medium text-slate-700">
              <span
                className={`h-2 w-2 rounded-full ${
                  isPotassiumMet ? 'bg-emerald-500' : 'bg-teal-500'
                }`}
              />
              <span>钾摄入 · 细胞内锁水消肿</span>
            </div>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                isPotassiumMet
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/70'
                  : 'bg-teal-50 text-teal-700 border border-teal-200/70'
              }`}
            >
              {isPotassiumMet ? '已达标' : `还差 ${remainingPotassiumMg} mg`}
            </span>
          </div>

          <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                isPotassiumMet ? 'bg-emerald-500' : 'bg-teal-500'
              }`}
              style={{ width: `${potassiumRatio}%` }}
            />
          </div>

          <div className="flex items-center justify-between text-xs tabular-nums">
            <span className="font-semibold text-slate-800">
              已摄入 {summary.potassiumMg}{' '}
              <span className="font-normal text-slate-400">/ {targetPotassiumMg} mg</span>
            </span>
            <span className={isPotassiumMet ? 'font-medium text-emerald-600' : 'text-slate-400'}>
              {potassiumPercent}%
            </span>
          </div>

          <div
            className={`mt-2 rounded-xl border px-3 py-2 text-[11px] sm:text-xs font-medium leading-relaxed ${
              summary.naKBalanceStatus.state === 'optimal'
                ? 'border-emerald-200/80 bg-emerald-50/80 text-emerald-800'
                : summary.naKBalanceStatus.state === 'high_na_low_k'
                  ? 'border-amber-300/80 bg-amber-50/90 text-amber-900'
                  : 'border-slate-200/70 bg-slate-50/80 text-slate-600'
            }`}
          >
            {summary.naKBalanceStatus.message}
          </div>
        </div>
      </section>

      {/* 4. Hydration & Quick Weight Check-in Row */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
        {/* Daily Hydration Check-in Card */}
        <div className="rounded-2xl bg-white border border-slate-200/70 shadow-sm p-4 flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-50 text-sky-600 shrink-0">
                <Droplets className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <h2 className="text-sm font-semibold text-slate-900">每日饮水打卡</h2>
                  {waterDynamicDeltaMl > 0 && (
                    <span className="rounded-full bg-cyan-50 border border-cyan-200/80 px-2 py-0.5 text-[10px] font-semibold text-cyan-700 tabular-nums">
                      动态上调 +{waterDynamicDeltaMl}ml
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-600 tabular-nums truncate">
                  今日饮水{' '}
                  <span className="font-bold text-slate-900">{waterMl}</span> / {targetWaterMl} ml
                  <span className="ml-1 text-slate-400">({(waterMl / 1000).toFixed(2)} L)</span>
                </p>
                {waterDynamicDeltaMl > 0 && (
                  <p className="text-[11px] text-sky-700/90 tabular-nums truncate mt-0.5">
                    基础 {summary.baseTargetWaterMl}
                    {summary.workoutWaterBonusMl > 0
                      ? ` + 运动排汗 ${summary.workoutWaterBonusMl}`
                      : ''}
                    {summary.carbCycleWaterDeltaMl > 0
                      ? ` + 储糖补偿 ${summary.carbCycleWaterDeltaMl}`
                      : ''}{' '}
                    ml
                  </p>
                )}
              </div>
            </div>
            <span
              className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums ${
                isWaterGoalReached
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-sky-50 text-sky-700'
              }`}
            >
              {isWaterGoalReached ? `已达标 ${waterPercent}%` : `${waterPercent}%`}
            </span>
          </div>

          <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                isWaterGoalReached
                  ? 'bg-gradient-to-r from-emerald-500 to-teal-400'
                  : 'bg-sky-500 bg-gradient-to-r from-sky-500 to-cyan-400'
              }`}
              style={{ width: `${waterBarWidth}%` }}
            />
          </div>

          <div className="grid grid-cols-4 gap-1.5">
            {WATER_QUICK_DELTAS.map(({ delta, label }) => {
              const isSubtract = delta < 0;
              return (
                <button
                  key={label}
                  type="button"
                  disabled={isSubtract && waterMl <= 0}
                  onClick={() => void dailyStatusRepo.addWater(selectedDate, delta)}
                  className={`rounded-xl px-2 py-2 text-xs font-semibold tabular-nums transition active:scale-[0.98] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                    isSubtract
                      ? 'border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                      : 'border border-sky-200/80 bg-sky-50/80 text-sky-700 hover:bg-sky-100/90'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          <p className="text-[11px] text-slate-500 tabular-nums">
            配合今日钠摄入 ({summary.sodiumMg}mg)，高水合有助于代谢与排水
          </p>
        </div>

        {/* Quick Weight Check-in */}
        <form
          onSubmit={handleSaveWeight}
          className="rounded-2xl bg-white border border-slate-200/70 shadow-sm p-4 flex flex-col justify-between gap-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                <Scale className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-slate-900">快速体重打卡</h2>
                <p className="text-xs text-slate-500">
                  {selectedDateWeight
                    ? `当日已记录 ${selectedDateWeight.weightKg.toFixed(1)} kg`
                    : `最近体重 ${defaultWeightValue.toFixed(1)} kg`}
                </p>
              </div>
            </div>
            {weightSavedNotice && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                <Check className="h-3.5 w-3.5" />
                已记录
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <input
                type="number"
                inputMode="decimal"
                step="0.1"
                min={20}
                max={300}
                value={weightInput}
                onChange={(e) => setWeightInput(e.target.value)}
                aria-label="体重（公斤）"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-3.5 pr-10 py-2.5 text-sm font-bold text-slate-900 tabular-nums focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-slate-400">
                kg
              </span>
            </div>
            <button
              type="submit"
              disabled={savingWeight}
              className="shrink-0 rounded-xl bg-slate-900 hover:bg-slate-800 active:scale-[0.98] disabled:opacity-60 px-4 py-2.5 text-sm font-semibold text-white transition cursor-pointer"
            >
              {savingWeight ? '保存中...' : '记录体重'}
            </button>
          </div>
        </form>
      </section>

      {/* 4.2. Sleep, Recovery Readiness & Opt-In ISSN Supplement Cabin */}
      <RecoveryAndSupplementsPanel selectedDate={selectedDate} profile={profile} />

      {/* 4.5. Quick Actions Row */}
      <section className="grid grid-cols-2 gap-3 sm:gap-3.5">
        <button
          type="button"
          onClick={() => onNavigate('meals')}
          className="group rounded-2xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] p-4 text-left text-white shadow-sm shadow-emerald-600/20 transition flex flex-col justify-between min-h-[104px] cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15">
              <Utensils className="h-4 w-4" />
            </div>
            <Plus className="h-5 w-5 text-white/80 group-hover:scale-110 transition-transform" />
          </div>
          <div className="mt-3">
            <div className="text-base font-bold">+ 记饮食</div>
            <div className="text-xs text-emerald-100 mt-0.5">AI 识菜 · 食物库 · 常吃</div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('workouts')}
          className="group rounded-2xl bg-white hover:bg-slate-50 active:scale-[0.99] border border-slate-200/80 shadow-sm p-4 text-left text-slate-900 transition flex flex-col justify-between min-h-[104px] cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
              <Dumbbell className="h-4 w-4" />
            </div>
            <Plus className="h-5 w-5 text-slate-400 group-hover:text-sky-600 group-hover:scale-110 transition-all" />
          </div>
          <div className="mt-3">
            <div className="text-base font-bold text-slate-900">+ 记运动</div>
            <div className="text-xs text-slate-500 mt-0.5">有氧消耗 · 力量训练容量</div>
          </div>
        </button>
      </section>

      {/* 5. Trend Charts & Weekly Review */}
      <TrendChartsCard selectedDate={selectedDate} profile={profile} />

      {/* 5.5. Collapsible Body Measurements, US Navy BF%/FFMI & Local Progress Photos */}
      <BodyCompositionCard
        selectedDate={selectedDate}
        profile={profile}
        onOpenSettings={() => onNavigate('coach', 'settings')}
      />

      {/* 6. Today's Timeline Card */}
      <section className="rounded-2xl bg-white border border-slate-200/70 shadow-sm p-4 sm:p-5 space-y-6">
        {/* Meals Timeline */}
        <div>
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <Utensils className="h-4 w-4 text-emerald-600" />
              <h2 className="text-sm sm:text-base font-semibold text-slate-900">当日饮食记录</h2>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 tabular-nums">
                {meals.length} 笔
              </span>
            </div>
            <span className="text-xs font-semibold text-emerald-700 tabular-nums">
              共 {summary.intakeCalories} kcal
            </span>
          </div>

          {meals.length === 0 ? (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-5 text-center sm:text-left">
              <div>
                <p className="text-sm font-medium text-slate-700">这一天还没有饮食记录</p>
                <p className="text-xs text-slate-500 mt-0.5">
                  支持内置中国食物库离线快记，也可配置 AI 拍照一键估重。
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('meals')}
                className="shrink-0 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white transition cursor-pointer"
              >
                去记一餐
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {meals.map((meal) => (
                <li
                  key={meal.id}
                  className="py-3 first:pt-1 last:pb-0 flex items-start justify-between gap-3"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    {meal.localPhotoDataUrl ? (
                      <img
                        src={meal.localPhotoDataUrl}
                        alt={meal.title}
                        className="h-12 w-12 rounded-xl object-cover border border-slate-200/70 shrink-0"
                      />
                    ) : (
                      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 shrink-0">
                        <Utensils className="h-4 w-4" />
                      </div>
                    )}

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded-md border px-1.5 py-0.5 text-[11px] font-medium ${
                            MEAL_TYPE_STYLES[meal.mealType]
                          }`}
                        >
                          {MEAL_TYPE_LABELS[meal.mealType]}
                        </span>
                        <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">
                          {MEAL_SOURCE_LABELS[meal.source]}
                        </span>
                        {meal.timingTag && meal.timingTag !== 'regular' && (
                          <span
                            className={`rounded-md border px-1.5 py-0.5 text-[11px] font-semibold ${
                              WORKOUT_TIMING_BADGES[meal.timingTag].className
                            }`}
                          >
                            {WORKOUT_TIMING_BADGES[meal.timingTag].label}
                          </span>
                        )}
                        <span className="text-sm font-semibold text-slate-900 truncate">
                          {meal.title}
                        </span>
                      </div>
                      {meal.portionNote && (
                        <p className="mt-0.5 text-xs text-slate-500 truncate">{meal.portionNote}</p>
                      )}
                      <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-slate-500 tabular-nums">
                        <span>蛋 {meal.proteinG}g</span>
                        <span>碳 {meal.carbsG}g</span>
                        <span>脂 {meal.fatG}g</span>
                        {(meal.fiberG ?? 0) > 0 && (
                          <span className="font-medium text-lime-700">
                            纤 {meal.fiberG}g
                          </span>
                        )}
                        {(meal.sodiumMg ?? 0) > 0 && (
                          <span className="font-medium text-indigo-600">
                            钠 {meal.sodiumMg}mg
                          </span>
                        )}
                        {(meal.potassiumMg ?? 0) > 0 && (
                          <span className="font-medium text-teal-700">
                            钾 {meal.potassiumMg}mg
                          </span>
                        )}
                      </div>
                      {meal.items.length > 0 && (
                        <p className="mt-1 text-[11px] text-slate-400 truncate">
                          {meal.items.map((sub) => `${sub.name} ${sub.amountDesc}`).join(' · ')}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="text-right tabular-nums">
                      <div className="text-sm font-bold text-slate-900">{meal.calories}</div>
                      <div className="text-[11px] text-slate-400">kcal</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void mealRepo.softDelete(meal.id)}
                      aria-label={`删除 ${meal.title}`}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="border-t border-slate-100" />

        {/* Workouts Timeline */}
        <div>
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <Dumbbell className="h-4 w-4 text-sky-600" />
              <h2 className="text-sm sm:text-base font-semibold text-slate-900">当日运动记录</h2>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 tabular-nums">
                {workouts.length} 项
              </span>
            </div>
            <span className="text-xs font-semibold text-sky-700 tabular-nums">
              共消耗 {summary.workoutCalories} kcal
            </span>
          </div>

          {workouts.length === 0 ? (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-5 text-center sm:text-left">
              <div>
                <p className="text-sm font-medium text-slate-700">这一天还没有运动记录</p>
                <p className="text-xs text-slate-500 mt-0.5">
                  记录有氧时长或力量组数后，系统会自动计算运动消耗并补回可吃额度。
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('workouts')}
                className="shrink-0 rounded-xl bg-sky-600 hover:bg-sky-700 px-3.5 py-2 text-xs font-semibold text-white transition cursor-pointer"
              >
                去记运动
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {workouts.map((workout) => (
                <li
                  key={workout.id}
                  className="py-3 first:pt-1 last:pb-0 flex items-start justify-between gap-3"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`flex h-11 w-11 items-center justify-center rounded-xl shrink-0 ${
                        workout.category === 'strength'
                          ? 'bg-violet-50 text-violet-600'
                          : 'bg-sky-50 text-sky-600'
                      }`}
                    >
                      {workout.category === 'strength' ? (
                        <Dumbbell className="h-4 w-4" />
                      ) : (
                        <Flame className="h-4 w-4" />
                      )}
                    </div>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded-md border px-1.5 py-0.5 text-[11px] font-medium ${
                            workout.category === 'strength'
                              ? 'bg-violet-50 text-violet-700 border-violet-200/70'
                              : 'bg-sky-50 text-sky-700 border-sky-200/70'
                          }`}
                        >
                          {workout.category === 'strength' ? '力量训练' : '有氧运动'}
                        </span>
                        <span className="text-sm font-semibold text-slate-900 truncate">
                          {workout.title}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500 tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5 text-slate-400" />
                          {workout.durationMinutes} 分钟
                        </span>
                        {workout.category === 'strength' && workout.totalVolumeKg > 0 && (
                          <span className="font-medium text-violet-700">
                            总容量 {workout.totalVolumeKg} kg
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="text-right tabular-nums">
                      <div className="text-sm font-bold text-sky-600">
                        -{workout.caloriesBurned}
                      </div>
                      <div className="text-[11px] text-slate-400">kcal</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void workoutRepo.softDelete(workout.id)}
                      aria-label={`删除 ${workout.title}`}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
