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
  RefreshCw,
  RotateCcw,
  Settings,
  Sparkles,
  ThumbsDown,
  UtensilsCrossed
} from 'lucide-react';
import { generateCustomPrepRecipeWithAi } from '../../ai/aiClient';
import type { AiCustomRecipeResult } from '../../ai/schemas';
import { dailyStatusRepo, mealRepo, workoutRepo } from '../../db/database';
import { CARB_DAY_OPTIONS } from '../../domain/carbCycle';
import { sodiumToSaltGrams, summarizeDailyEnergy } from '../../domain/energy';
import {
  IFBB_PREP_RECIPES,
  RECIPE_SCENARIO_OPTIONS,
  recommendMealsForGap,
  type RecipeExcludeTag,
  type RecipeScenario,
  type RecipeStyleFilter,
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

const PAGE_SIZE = 3;
const DISLIKED_RECIPES_STORAGE_KEY = 'califit_disliked_recipes_v1';

const STYLE_FILTER_OPTIONS: Array<{ id: RecipeStyleFilter; label: string }> = [
  { id: 'all', label: `全部风味 (${IFBB_PREP_RECIPES.length}道)` },
  { id: 'home_tasty', label: '🏠 家常美味健康菜' },
  { id: 'ifbb_pro', label: '🏆 IFBB 备赛纯净餐' }
];

const EXCLUSION_CHIP_OPTIONS: Array<{ id: RecipeExcludeTag; label: string }> = [
  { id: 'seafood', label: '不吃鱼虾水产' },
  { id: 'beef_lamb', label: '不吃牛羊肉' },
  { id: 'supplement', label: '不用蛋白粉/补剂' }
];

function loadDislikedRecipeIds(): string[] {
  try {
    const raw = window.localStorage.getItem(DISLIKED_RECIPES_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((item): item is string => typeof item === 'string');
    }
    return [];
  } catch {
    return [];
  }
}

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
  const [styleFilter, setStyleFilter] = useState<RecipeStyleFilter>('all');
  const [excludeTags, setExcludeTags] = useState<RecipeExcludeTag[]>([]);
  const [dislikedRecipeIds, setDislikedRecipeIds] = useState<string[]>(() =>
    loadDislikedRecipeIds()
  );
  const [batchIndex, setBatchIndex] = useState(0);
  const [showAll, setShowAll] = useState(false);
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

  // Persist disliked recipes to localStorage
  useEffect(() => {
    try {
      window.localStorage.setItem(DISLIKED_RECIPES_STORAGE_KEY, JSON.stringify(dislikedRecipeIds));
    } catch {
      // Ignore storage quota or private mode errors
    }
  }, [dislikedRecipeIds]);

  // Reset batch page to 0 whenever filters change
  useEffect(() => {
    setBatchIndex(0);
  }, [scenario, styleFilter, excludeTags, scaleToGap]);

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

  const carbCycleEnabled = Boolean(profile.enableCarbCycle);
  const effectiveCarbDayType: CarbDayType = carbCycleEnabled
    ? (dailyStatus?.carbDayType ?? 'standard')
    : 'standard';
  const carbDayOption =
    CARB_DAY_OPTIONS.find((opt) => opt.id === effectiveCarbDayType) ?? CARB_DAY_OPTIONS[0];

  const summary = useMemo(
    () => summarizeDailyEnergy(profile, meals, workouts, effectiveCarbDayType),
    [profile, meals, workouts, effectiveCarbDayType]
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
  const remainingSodiumMg = Math.max(0, summary.effectiveTargetSodiumMg - summary.sodiumMg);

  const plans = useMemo(
    () =>
      recommendMealsForGap({
        remainingProteinG,
        remainingCarbsG,
        remainingFatG,
        remainingSodiumMg,
        scenario,
        scaleToGap,
        styleFilter,
        excludeTags,
        excludedRecipeIds: dislikedRecipeIds
      }),
    [
      remainingProteinG,
      remainingCarbsG,
      remainingFatG,
      remainingSodiumMg,
      scenario,
      scaleToGap,
      styleFilter,
      excludeTags,
      dislikedRecipeIds
    ]
  );

  const totalBatches = Math.max(1, Math.ceil(plans.length / PAGE_SIZE));
  const safeBatchIndex = Math.min(batchIndex, totalBatches - 1);

  const visiblePlans = useMemo(() => {
    if (showAll) return plans;
    const start = safeBatchIndex * PAGE_SIZE;
    return plans.slice(start, start + PAGE_SIZE);
  }, [plans, showAll, safeBatchIndex]);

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

  const handleToggleExcludeTag = (tag: RecipeExcludeTag) => {
    setExcludeTags((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag]
    );
  };

  const handleDislikeRecipe = (recipeId: string) => {
    setDislikedRecipeIds((prev) => (prev.includes(recipeId) ? prev : [...prev, recipeId]));
  };

  const handleRestoreDisliked = () => {
    setDislikedRecipeIds([]);
    setBatchIndex(0);
  };

  const handleResetAllFilters = () => {
    setScenario('all');
    setStyleFilter('all');
    setExcludeTags([]);
    setDislikedRecipeIds([]);
    setBatchIndex(0);
    setShowAll(false);
  };

  const handleNextBatch = () => {
    setShowAll(false);
    setBatchIndex((prev) => {
      const current = Math.min(prev, totalBatches - 1);
      return (current + 1) % totalBatches;
    });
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

      const portionNote =
        plan.recipe.style === 'home_tasty'
          ? plan.isGapScaled
            ? '家常缺口精算生重配方'
            : '家常健康生重配方'
          : plan.isGapScaled
            ? 'IFBB 缺口精算生重配方'
            : 'IFBB 标准生重配方';

      await mealRepo.add({
        date: selectedDate,
        mealType,
        timingTag: effectiveTimingTag,
        title: plan.recipe.title,
        portionNote,
        calories: plan.calories,
        proteinG: plan.proteinG,
        carbsG: plan.carbsG,
        fatG: plan.fatG,
        fiberG: plan.fiberG,
        sodiumMg: plan.sodiumMg,
        potassiumMg: plan.potassiumMg,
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
      const potassiumMg = Math.round(aiRecipe.potassiumMg ?? 0);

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
        fiberG: aiRecipe.fiberG ?? 0,
        sodiumMg,
        potassiumMg,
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
            {carbCycleEnabled && (
              <span
                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                  CARB_DAY_BADGE_STYLES[effectiveCarbDayType]
                }`}
              >
                {carbDayOption.shortLabel}
              </span>
            )}
            <h2 className="text-sm sm:text-base font-bold text-slate-900">
              智能营养缺口推荐菜单
            </h2>
          </div>
          <span className="text-[11px] font-medium text-slate-500 tabular-nums">
            离线内置 {IFBB_PREP_RECIPES.length} 道 · 当前可选 {plans.length} 道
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

        {/* Style Switcher Pills */}
        <div className="space-y-2">
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="radiogroup"
            aria-label="食谱风味筛选"
          >
            {STYLE_FILTER_OPTIONS.map((opt) => {
              const active = styleFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setStyleFilter(opt.id)}
                  className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                    active
                      ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>

          {/* Dietary Exclusion Multi-Select Chips */}
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="忌口排除">
            <span className="text-[11px] font-medium text-slate-400 mr-0.5">忌口排除：</span>
            {EXCLUSION_CHIP_OPTIONS.map((chip) => {
              const active = excludeTags.includes(chip.id);
              return (
                <button
                  key={chip.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleToggleExcludeTag(chip.id)}
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition cursor-pointer ${
                    active
                      ? 'bg-rose-50 text-rose-700 border-rose-300 shadow-xs'
                      : 'bg-slate-50 text-slate-600 border-slate-200/80 hover:bg-slate-100'
                  }`}
                >
                  <span>{active ? `已排除 · ${chip.label}` : chip.label}</span>
                </button>
              );
            })}
          </div>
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
              AI 冰箱食材凑菜（按今日剩余缺口定制生重食谱）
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
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="font-semibold text-indigo-700">
                          钠 {Math.round(aiRecipe.sodiumMg ?? 0)}mg (≈{' '}
                          {sodiumToSaltGrams(Math.round(aiRecipe.sodiumMg ?? 0))}g 盐)
                        </span>
                        <span className="font-semibold text-teal-700">
                          钾 {Math.round(aiRecipe.potassiumMg ?? 0)}mg
                        </span>
                      </div>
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
                        <UtensilsCrossed className="h-3.5 w-3.5 shrink-0" />
                        装入备餐拼盘微调
                      </button>
                      <button
                        type="button"
                        disabled={savingAiRecipe}
                        onClick={() => void handleDirectSaveAiRecipe()}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-sm shadow-emerald-600/20 transition cursor-pointer"
                      >
                        <Check className="h-4 w-4 shrink-0" />
                        {savingAiRecipe ? '保存中...' : '直接记入本餐'}
                      </button>
                    </div>
                  </article>
                )}
              </>
            )}
          </div>
        )}
      </section>

      {/* Batch Menu Switcher Bar & Disliked Restore Strip */}
      <div className="space-y-2">
        {plans.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white border border-slate-200/70 shadow-sm px-3.5 py-2.5">
            <div className="flex items-center gap-2 text-xs text-slate-600 tabular-nums">
              <span className="font-semibold text-slate-800">
                {showAll
                  ? `正在展示全部 ${plans.length} 道推荐菜`
                  : `本批精选 ${visiblePlans.length} 道（共 ${plans.length} 道）`}
              </span>
              {plans.length > PAGE_SIZE && (
                <button
                  type="button"
                  onClick={() => setShowAll((prev) => !prev)}
                  className="text-emerald-700 hover:text-emerald-800 font-medium underline underline-offset-2 cursor-pointer"
                >
                  {showAll ? '收起为精选 3 道' : `查看全部 (${plans.length}道)`}
                </button>
              )}
            </div>

            {totalBatches > 1 && (
              <button
                type="button"
                onClick={handleNextBatch}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200/80 px-3 py-1.5 text-xs font-semibold text-emerald-800 transition active:scale-[0.98] cursor-pointer tabular-nums"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>
                  换一批 (第 {safeBatchIndex + 1}/{totalBatches} 批)
                </span>
              </button>
            )}
          </div>
        )}

        {dislikedRecipeIds.length > 0 && (
          <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-100/90 border border-slate-200/70 px-3.5 py-2 text-xs text-slate-600">
            <span className="tabular-nums">
              已跳过 {dislikedRecipeIds.length} 道不喜欢的菜
            </span>
            <button
              type="button"
              onClick={handleRestoreDisliked}
              className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>恢复全部</span>
            </button>
          </div>
        )}
      </div>

      {/* Curated Gap-Scaled Recipe Cards or Empty State */}
      {plans.length === 0 ? (
        <section className="rounded-2xl bg-white border border-dashed border-slate-300 p-6 sm:p-8 text-center space-y-3">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
            <UtensilsCrossed className="h-5 w-5" />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm sm:text-base font-bold text-slate-800">
              当前筛选条件下的菜品已全部跳过或被排除
            </h3>
            <p className="text-xs text-slate-500">
              可以放宽忌口/风味条件，或一键恢复已跳过的菜品重新挑选。
            </p>
          </div>
          <button
            type="button"
            onClick={handleResetAllFilters}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-sm shadow-emerald-600/20 transition cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" />
            <span>重置筛选与跳过列表</span>
          </button>
        </section>
      ) : (
        <div className="space-y-3">
          {visiblePlans.map((plan) => {
            const { recipe } = plan;
            const isGuideOpen = Boolean(expandedTips[recipe.id]);
            const isSaving = savingRecipeId === recipe.id;

            return (
              <article
                key={recipe.id}
                className="rounded-2xl bg-white border border-slate-200/70 shadow-sm p-4 sm:p-5 space-y-3"
              >
                {/* Card Header: Title + Match Score + Dislike/Swap + Inspiration + Prep Time + Timing Tag */}
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm sm:text-base font-bold text-slate-900 leading-snug">
                      {recipe.title}
                    </h3>
                    <div className="shrink-0 flex items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 tabular-nums">
                        <Flame className="h-3 w-3 text-emerald-600" />
                        匹配 {plan.matchScore}%
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDislikeRecipe(recipe.id)}
                        title="不喜欢这道，换一道其他菜"
                        aria-label={`不喜欢 ${recipe.title}，换一道`}
                        className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 px-2 py-0.5 text-[11px] font-medium text-slate-500 transition cursor-pointer"
                      >
                        <ThumbsDown className="h-3 w-3" />
                        <span>换一道</span>
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                        recipe.style === 'home_tasty'
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200/80'
                          : 'bg-slate-100 text-slate-700 border-slate-200/80'
                      }`}
                    >
                      {recipe.style === 'home_tasty' ? '🏠 家常菜' : '🏆 IFBB 备赛'}
                    </span>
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
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="font-semibold text-indigo-700">
                      钠 {plan.sodiumMg}mg (≈ {sodiumToSaltGrams(plan.sodiumMg)}g 盐)
                    </span>
                    <span className="font-semibold text-teal-700">钾 {plan.potassiumMg}mg</span>
                  </div>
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
                    装入备餐拼盘微调
                  </button>
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => void handleDirectSavePlan(plan)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-sm shadow-emerald-600/20 transition cursor-pointer"
                  >
                    <Check className="h-4 w-4 shrink-0" />
                    {isSaving ? '保存中...' : '直接记入本餐'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
