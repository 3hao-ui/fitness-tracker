import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertCircle,
  Bot,
  Check,
  ChefHat,
  ChevronDown,
  ChevronUp,
  Clock,
  Flame,
  Loader2,
  Settings,
  Sparkles,
  UtensilsCrossed
} from 'lucide-react';
import { generateCustomPrepRecipeWithAi } from '../../ai/aiClient';
import type { AiCustomRecipeResult } from '../../ai/schemas';
import { dailyStatusRepo, mealRepo, workoutRepo } from '../../db/database';
import { CARB_DAY_OPTIONS } from '../../domain/carbCycle';
import {
  DEFAULT_TARGET_SODIUM_MG,
  sodiumToSaltGrams,
  summarizeDailyEnergy
} from '../../domain/energy';
import {
  IFBB_PREP_RECIPES,
  RECIPE_SCENARIO_OPTIONS,
  recommendMealsForGap,
  type RecipeScenario,
  type RecommendedRecipePlan
} from '../../domain/recommendedRecipes';
import { hasValidAiKey, useSettingsStore } from '../../settings/settingsStore';
import type {
  CarbDayType,
  MealSubItem,
  MealType,
  UserProfile,
  WorkoutTimingTag
} from '../../types/models';

export interface RecommendedMealsPanelProps {
  selectedDate: string;
  profile: UserProfile;
  mealType: MealType;
  timingTag: WorkoutTimingTag;
  onSelectTimingTag: (tag: WorkoutTimingTag) => void;
  onLoadIntoPrepBowl: (title: string, items: MealSubItem[], timingTag: WorkoutTimingTag) => void;
  onSaved: (toastMessage: string) => void;
  onOpenSettings: () => void;
}

const CARB_DAY_BADGE_STYLES: Record<CarbDayType, string> = {
  standard: 'bg-slate-100 text-slate-700 border-slate-200/80',
  high: 'bg-amber-50 text-amber-800 border-amber-200/80',
  medium: 'bg-emerald-50 text-emerald-800 border-emerald-200/80',
  low: 'bg-sky-50 text-sky-800 border-sky-200/80'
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

function getInitialScenario(timingTag: WorkoutTimingTag): RecipeScenario {
  if (timingTag === 'pre_workout') return 'pre_workout';
  if (timingTag === 'post_workout') return 'post_workout';
  return 'all';
}

export function RecommendedMealsPanel({
  selectedDate,
  profile,
  mealType,
  timingTag,
  onSelectTimingTag,
  onLoadIntoPrepBowl,
  onSaved,
  onOpenSettings
}: RecommendedMealsPanelProps) {
  const settings = useSettingsStore((state) => state.settings);
  const aiReady = hasValidAiKey(settings.ai);

  const [scenario, setScenario] = useState<RecipeScenario>(() => getInitialScenario(timingTag));
  const [scaleToGap, setScaleToGap] = useState(true);
  const [expandedTips, setExpandedTips] = useState<Record<string, boolean>>({});
  const [savingRecipeId, setSavingRecipeId] = useState<string | null>(null);

  // Collapsible AI Fridge Custom Recipe state
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);
  const [fridgeInput, setFridgeInput] = useState('');
  const [generatingAi, setGeneratingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiRecipe, setAiRecipe] = useState<AiCustomRecipeResult | null>(null);
  const [savingAiRecipe, setSavingAiRecipe] = useState(false);

  // Sync scenario automatically when user switches peri-workout timing tag in meal header
  useEffect(() => {
    if (timingTag === 'pre_workout') {
      setScenario('pre_workout');
    } else if (timingTag === 'post_workout') {
      setScenario('post_workout');
    }
  }, [timingTag]);

  const meals = useLiveQuery(() => mealRepo.listByDate(selectedDate), [selectedDate]) ?? [];
  const workouts = useLiveQuery(() => workoutRepo.listByDate(selectedDate), [selectedDate]) ?? [];
  const dailyStatus = useLiveQuery(() => dailyStatusRepo.getByDate(selectedDate), [selectedDate]);

  const carbDayType: CarbDayType = dailyStatus?.carbDayType ?? 'standard';
  const carbDayOption =
    CARB_DAY_OPTIONS.find((opt) => opt.id === carbDayType) ?? CARB_DAY_OPTIONS[0];

  const summary = useMemo(
    () => summarizeDailyEnergy(profile, meals, workouts, carbDayType),
    [profile, meals, workouts, carbDayType]
  );

  const remainingProteinG = Math.max(
    0,
    Math.round((summary.effectiveTargets.targetProteinG - summary.proteinG) * 10) / 10
  );
  const remainingCarbsG = Math.max(
    0,
    Math.round((summary.effectiveTargets.targetCarbsG - summary.carbsG) * 10) / 10
  );
  const remainingFatG = Math.max(
    0,
    Math.round((summary.effectiveTargets.targetFatG - summary.fatG) * 10) / 10
  );
  const targetSodiumMg = profile.targetSodiumMg ?? DEFAULT_TARGET_SODIUM_MG;
  const remainingSodiumMg = Math.max(0, targetSodiumMg - summary.sodiumMg);

  const plans = useMemo(
    () =>
      recommendMealsForGap({
        remainingProteinG,
        remainingCarbsG,
        remainingFatG,
        remainingSodiumMg,
        scenario,
        scaleToGap
      }),
    [remainingProteinG, remainingCarbsG, remainingFatG, remainingSodiumMg, scenario, scaleToGap]
  );

  const activeScenarioOption =
    RECIPE_SCENARIO_OPTIONS.find((opt) => opt.id === scenario) ?? RECIPE_SCENARIO_OPTIONS[0];

  const handleSelectScenario = (nextScenario: RecipeScenario) => {
    setScenario(nextScenario);
    if (nextScenario === 'pre_workout') {
      onSelectTimingTag('pre_workout');
    } else if (nextScenario === 'post_workout') {
      onSelectTimingTag('post_workout');
    }
  };

  const toggleRecipeGuide = (recipeId: string) => {
    setExpandedTips((prev) => ({
      ...prev,
      [recipeId]: !prev[recipeId]
    }));
  };

  const handleDirectSavePlan = async (plan: RecommendedRecipePlan) => {
    if (savingRecipeId) return;
    try {
      setSavingRecipeId(plan.recipe.id);
      const effectiveTimingTag: WorkoutTimingTag =
        timingTag === 'regular' ? plan.recipe.timingTag : timingTag;

      await mealRepo.add({
        date: selectedDate,
        mealType,
        timingTag: effectiveTimingTag,
        title: plan.recipe.title,
        portionNote: plan.isGapScaled ? 'IFBB 缺口精算生重配方' : 'IFBB 标准生重配方',
        calories: plan.calories,
        proteinG: plan.proteinG,
        carbsG: plan.carbsG,
        fatG: plan.fatG,
        sodiumMg: plan.sodiumMg,
        items: plan.items.map((item) => ({ ...item })),
        source: 'recipe'
      });

      onSaved(`已记入「${plan.recipe.title}」(${plan.calories} kcal)`);
    } finally {
      setSavingRecipeId(null);
    }
  };

  const handleGenerateAiRecipe = async () => {
    if (generatingAi) return;
    const trimmed = fridgeInput.trim();
    if (!trimmed) {
      setAiError('请先输入冰箱现有的食材，例如：牛腱子、土豆、洋葱，做一顿练后晚餐');
      return;
    }

    try {
      setGeneratingAi(true);
      setAiError(null);
      const result = await generateCustomPrepRecipeWithAi(settings.ai, {
        fridgeIngredients: trimmed,
        scenarioLabel: activeScenarioOption.label,
        remainingProteinG,
        remainingCarbsG,
        remainingFatG,
        remainingSodiumMg
      });
      setAiRecipe(result);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'AI 生成食谱失败，请稍后重试');
    } finally {
      setGeneratingAi(false);
    }
  };

  const handleDirectSaveAiRecipe = async () => {
    if (!aiRecipe || savingAiRecipe) return;
    try {
      setSavingAiRecipe(true);
      const effectiveTimingTag: WorkoutTimingTag =
        timingTag === 'regular' ? aiRecipe.timingTag : timingTag;
      const calories = Math.round(aiRecipe.calories);
      const sodiumMg = Math.round(aiRecipe.sodiumMg ?? 0);

      await mealRepo.add({
        date: selectedDate,
        mealType,
        timingTag: effectiveTimingTag,
        title: aiRecipe.title,
        portionNote: aiRecipe.portionNote || 'AI 冰箱缺口精算生重配方',
        calories,
        proteinG: aiRecipe.proteinG,
        carbsG: aiRecipe.carbsG,
        fatG: aiRecipe.fatG,
        sodiumMg,
        items: aiRecipe.items.map((item) => ({ ...item })),
        source: 'recipe'
      });

      onSaved(`已记入「${aiRecipe.title}」(${calories} kcal)`);
    } finally {
      setSavingAiRecipe(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Live Gap & Scaling Control Banner */}
      <section className="rounded-2xl bg-white border border-slate-200/70 shadow-sm p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                CARB_DAY_BADGE_STYLES[carbDayType]
              }`}
            >
              {carbDayOption.shortLabel}
            </span>
            <h2 className="text-sm sm:text-base font-bold text-slate-900">
              IFBB 智能缺口精算备赛餐
            </h2>
          </div>
          <span className="text-[11px] font-medium text-slate-500 tabular-nums">
            离线内置 {IFBB_PREP_RECIPES.length} 道 · 当前匹配 {plans.length} 道
          </span>
        </div>

        {/* Live Remaining Gaps Strip */}
        <div className="rounded-xl bg-slate-50 border border-slate-200/70 px-3.5 py-2.5 text-xs text-slate-700 leading-relaxed tabular-nums">
          <span className="font-semibold text-emerald-700">蛋白还差 {remainingProteinG}g</span>
          <span className="mx-1.5 text-slate-300">·</span>
          <span className="font-semibold text-amber-700">碳水还差 {remainingCarbsG}g</span>
          <span className="mx-1.5 text-slate-300">·</span>
          <span className="font-semibold text-rose-700">脂肪还差 {remainingFatG}g</span>
          <span className="mx-1.5 text-slate-300">·</span>
          <span className="font-semibold text-indigo-700">剩余钠额度 {remainingSodiumMg}mg</span>
        </div>

        {/* Scaling Mode Toggle */}
        <div
          className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1"
          role="radiogroup"
          aria-label="食材克数计算模式"
        >
          <button
            type="button"
            role="radio"
            aria-checked={scaleToGap}
            onClick={() => setScaleToGap(true)}
            className={`rounded-lg px-3 py-2 text-xs font-semibold transition cursor-pointer ${
              scaleToGap
                ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/20'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            按今日剩余缺口自动算生重克数
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={!scaleToGap}
            onClick={() => setScaleToGap(false)}
            className={`rounded-lg px-3 py-2 text-xs font-semibold transition cursor-pointer ${
              !scaleToGap
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            标准基础克数
          </button>
        </div>

        {/* Scenario Filter Pills */}
        <div
          className="flex items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1"
          role="radiogroup"
          aria-label="备赛餐场景筛选"
        >
          {RECIPE_SCENARIO_OPTIONS.map((opt) => {
            const active = scenario === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => handleSelectScenario(opt.id)}
                className={`shrink-0 inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  active
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm shadow-emerald-600/20'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <span>{opt.icon}</span>
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Collapsible AI Fridge Custom Recipe Card */}
      <section className="rounded-2xl bg-white border border-slate-200/70 shadow-sm overflow-hidden">
        <button
          type="button"
          onClick={() => setAiDrawerOpen((prev) => !prev)}
          aria-expanded={aiDrawerOpen}
          className="w-full px-4 py-3.5 flex items-center justify-between gap-2 text-left hover:bg-slate-50/70 transition cursor-pointer"
        >
          <div className="flex items-center gap-2 min-w-0">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-violet-50 text-violet-600 shrink-0">
              <Bot className="h-4 w-4" />
            </div>
            <span className="text-xs sm:text-sm font-semibold text-slate-800 truncate">
              🤖 AI 冰箱食材凑菜（按今日剩余缺口定制生重食谱）
            </span>
          </div>
          {aiDrawerOpen ? (
            <ChevronUp className="h-4 w-4 text-slate-400 shrink-0" />
          ) : (
            <ChevronDown className="h-4 w-4 text-slate-400 shrink-0" />
          )}
        </button>

        {aiDrawerOpen && (
          <div className="border-t border-slate-100 px-4 py-3.5 space-y-3 bg-slate-50/40">
            {!aiReady ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5 text-xs text-slate-600">
                <span>未配置 AI API Key（不影响下方全部离线 IFBB 食谱），配置后可用冰箱食材定制。</span>
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:text-emerald-800 underline underline-offset-2 cursor-pointer shrink-0"
                >
                  <Settings className="h-3.5 w-3.5" />
                  前往设置
                </button>
              </div>
            ) : (
              <>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={fridgeInput}
                    onChange={(e) => setFridgeInput(e.target.value)}
                    placeholder="家里冰箱有牛腱子、土豆、洋葱，做一顿练后晚餐"
                    className="flex-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  />
                  <button
                    type="button"
                    disabled={generatingAi || !fridgeInput.trim()}
                    onClick={() => void handleGenerateAiRecipe()}
                    className="shrink-0 inline-flex items-center justify-center gap-1.5 rounded-xl bg-violet-600 hover:bg-violet-700 disabled:bg-slate-200 disabled:text-slate-400 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-sm transition cursor-pointer disabled:cursor-not-allowed"
                  >
                    {generatingAi ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        生成中...
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-4 w-4" />
                        AI 按缺口生成生重配方
                      </>
                    )}
                  </button>
                </div>

                {aiError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
                  >
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>{aiError}</span>
                  </div>
                )}

                {aiRecipe && (
                  <article className="rounded-2xl bg-white border-2 border-violet-200 p-4 space-y-3 shadow-sm">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-md bg-violet-50 border border-violet-200/80 px-2 py-0.5 text-[11px] font-semibold text-violet-700">
                            AI 冰箱定制
                          </span>
                          {aiRecipe.timingTag !== 'regular' && (
                            <span
                              className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                                WORKOUT_TIMING_BADGES[aiRecipe.timingTag].className
                              }`}
                            >
                              {WORKOUT_TIMING_BADGES[aiRecipe.timingTag].label}
                            </span>
                          )}
                        </div>
                        <h3 className="text-sm sm:text-base font-bold text-slate-900">
                          {aiRecipe.title}
                        </h3>
                      </div>
                    </div>

                    {/* Totals strip */}
                    <div className="rounded-xl bg-slate-50 border border-slate-200/70 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="font-bold text-slate-900 text-sm">
                          {Math.round(aiRecipe.calories)} kcal
                        </span>
                        <span className="text-slate-600">
                          蛋 {aiRecipe.proteinG}g · 碳 {aiRecipe.carbsG}g · 脂 {aiRecipe.fatG}g
                        </span>
                      </div>
                      <span className="font-semibold text-indigo-700">
                        钠 {Math.round(aiRecipe.sodiumMg ?? 0)}mg (≈{' '}
                        {sodiumToSaltGrams(Math.round(aiRecipe.sodiumMg ?? 0))}g 盐)
                      </span>
                    </div>

                    {/* Ingredient pills */}
                    {aiRecipe.items.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {aiRecipe.items.map((item, idx) => (
                          <span
                            key={`${item.name}-${item.amountDesc}-${idx}`}
                            className="inline-flex items-center gap-1 rounded-lg bg-slate-100/90 border border-slate-200/70 px-2 py-1 text-[11px] font-medium text-slate-700 tabular-nums"
                          >
                            <span>{item.name}</span>
                            <span className="font-semibold text-slate-900">{item.amountDesc}</span>
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Anti-dry tip & steps */}
                    <div className="rounded-xl bg-amber-50/70 border border-amber-200/70 p-3 space-y-2 text-xs">
                      <div className="font-semibold text-amber-900">
                        🔥 不柴秘籍：{aiRecipe.antiDryTip}
                      </div>
                      {aiRecipe.steps.length > 0 && (
                        <ol className="list-decimal list-inside space-y-1 text-slate-700 leading-relaxed">
                          {aiRecipe.steps.map((step, idx) => (
                            <li key={idx}>{step}</li>
                          ))}
                        </ol>
                      )}
                    </div>

                    {/* Actions */}
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() =>
                          onLoadIntoPrepBowl(
                            aiRecipe.title,
                            aiRecipe.items.map((item) => ({ ...item })),
                            aiRecipe.timingTag
                          )
                        }
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-500 bg-emerald-50/70 hover:bg-emerald-100 px-3.5 py-2 text-xs sm:text-sm font-semibold text-emerald-800 transition cursor-pointer"
                      >
                        🥣 装入备餐拼盘微调
                      </button>
                      <button
                        type="button"
                        disabled={savingAiRecipe}
                        onClick={() => void handleDirectSaveAiRecipe()}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-sm shadow-emerald-600/20 transition cursor-pointer"
                      >
                        <Check className="h-4 w-4" />
                        {savingAiRecipe ? '保存中...' : '✓ 直接记入本餐'}
                      </button>
                    </div>
                  </article>
                )}
              </>
            )}
          </div>
        )}
      </section>

      {/* IFBB Pro Gap-Scaled Recipe Cards */}
      <div className="space-y-3">
        {plans.map((plan) => {
          const { recipe } = plan;
          const isGuideOpen = Boolean(expandedTips[recipe.id]);
          const isSaving = savingRecipeId === recipe.id;

          return (
            <article
              key={recipe.id}
              className="rounded-2xl bg-white border border-slate-200/70 shadow-sm p-4 sm:p-5 space-y-3"
            >
              {/* Card Header: Title + Inspiration + Prep Time + Timing Tag + Sodium Trimmed */}
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 leading-snug">
                    {recipe.title}
                  </h3>
                  <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 tabular-nums">
                    <Flame className="h-3 w-3 text-emerald-600" />
                    匹配 {plan.matchScore}%
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center rounded-md border bg-amber-50 text-amber-800 border-amber-200/70 px-2 py-0.5 text-[11px] font-medium">
                    {recipe.athleteInspiration}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 tabular-nums">
                    <Clock className="h-3 w-3 text-slate-500" />
                    {recipe.prepMinutes} 分钟
                  </span>
                  {recipe.timingTag !== 'regular' && (
                    <span
                      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                        WORKOUT_TIMING_BADGES[recipe.timingTag].className
                      }`}
                    >
                      {WORKOUT_TIMING_BADGES[recipe.timingTag].label}
                    </span>
                  )}
                  {plan.sodiumTrimmed && (
                    <span className="inline-flex items-center rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                      控钠减盐已触发
                    </span>
                  )}
                </div>
              </div>

              {/* Match Reason Strip */}
              <div className="rounded-xl bg-emerald-50/80 border border-emerald-200/70 px-3 py-2 text-xs font-medium text-emerald-800 tabular-nums">
                {plan.matchReason}
              </div>

              {/* Live Totals Strip */}
              <div className="rounded-xl bg-slate-50 border border-slate-200/70 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  <span className="font-bold text-slate-900 text-sm">{plan.calories} kcal</span>
                  <span className="text-slate-700 font-medium">
                    蛋 {plan.proteinG}g · 碳 {plan.carbsG}g · 脂 {plan.fatG}g
                  </span>
                </div>
                <span className="font-semibold text-indigo-700">
                  钠 {plan.sodiumMg}mg (≈ {sodiumToSaltGrams(plan.sodiumMg)}g 盐)
                </span>
              </div>

              {/* Exact Raw-Weight & 1g-Seasoning Ingredient Pills */}
              <div className="flex flex-wrap gap-1.5">
                {plan.items.map((item, idx) => (
                  <span
                    key={`${recipe.id}-${item.name}-${idx}`}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-100/90 border border-slate-200/70 px-2.5 py-1 text-[11px] text-slate-700 tabular-nums"
                  >
                    <span className="font-medium text-slate-800">{item.name}</span>
                    <span className="font-bold text-emerald-700">{item.amountDesc}</span>
                  </span>
                ))}
              </div>

              {/* Expandable Anti-Dry Tip & 3-Step Guide */}
              <div className="rounded-xl border border-slate-200/70 bg-slate-50/50 overflow-hidden">
                <button
                  type="button"
                  onClick={() => toggleRecipeGuide(recipe.id)}
                  aria-expanded={isGuideOpen}
                  className="w-full px-3 py-2 flex items-center justify-between gap-2 text-xs font-semibold text-slate-700 hover:bg-slate-100/70 transition cursor-pointer"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <ChefHat className="h-3.5 w-3.5 text-amber-600" />
                    不柴秘籍 & 3 步做法
                  </span>
                  {isGuideOpen ? (
                    <ChevronUp className="h-4 w-4 text-slate-400" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-slate-400" />
                  )}
                </button>

                {isGuideOpen && (
                  <div className="border-t border-slate-200/70 bg-white px-3.5 py-3 space-y-2.5 text-xs">
                    <div className="rounded-lg bg-amber-50/80 border border-amber-200/70 px-3 py-2 text-amber-900 leading-relaxed">
                      <span className="font-bold">不柴秘籍：</span>
                      {recipe.antiDryTip}
                    </div>
                    <ol className="list-decimal list-inside space-y-1.5 text-slate-700 leading-relaxed">
                      {recipe.steps.map((step, idx) => (
                        <li key={idx}>{step}</li>
                      ))}
                    </ol>
                  </div>
                )}
              </div>

              {/* Dual Action Buttons */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() =>
                    onLoadIntoPrepBowl(
                      recipe.title,
                      plan.items.map((item) => ({ ...item })),
                      recipe.timingTag
                    )
                  }
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-500 bg-emerald-50/70 hover:bg-emerald-100 px-3.5 py-2 text-xs sm:text-sm font-semibold text-emerald-800 transition cursor-pointer"
                >
                  <UtensilsCrossed className="h-3.5 w-3.5 shrink-0" />
                  🥣 装入备餐拼盘微调
                </button>
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => void handleDirectSavePlan(plan)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-sm shadow-emerald-600/20 transition cursor-pointer"
                >
                  <Check className="h-4 w-4 shrink-0" />
                  {isSaving ? '保存中...' : '✓ 直接记入本餐'}
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
