import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  BookOpen,
  Calculator,
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  PenLine,
  Plus,
  Search,
  Sparkles,
  Star,
  Trash2,
  Utensils,
  X
} from 'lucide-react';
import type { AppTab } from '../../App';
import { favoriteRepo, mealRepo } from '../../db/database';
import {
  FOOD_CATEGORIES,
  PRESET_FOODS,
  scalePresetFoodByGrams,
  searchPresetFoods,
  type FoodCategory,
  type PresetFoodItem
} from '../../domain/presetFoods';
import { hasValidAiKey, useSettingsStore } from '../../settings/settingsStore';
import type { FavoriteFood, MealLog, MealSource, MealType } from '../../types/models';
import { formatDisplayDate } from '../../utils/date';
import { AiMealAnalyzer } from './AiMealAnalyzer';

export interface MealsPageProps {
  selectedDate: string;
  onNavigate: (tab: AppTab, subAction?: string) => void;
}

type MealLoggerMode = 'ai' | 'library' | 'manual';

const MEAL_SLOTS: Array<{ id: MealType; label: string }> = [
  { id: 'breakfast', label: '早餐' },
  { id: 'lunch', label: '午餐' },
  { id: 'dinner', label: '晚餐' },
  { id: 'snack', label: '加餐' }
];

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
  manual: '手动'
};

function getDefaultMealSlot(): MealType {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 10) return 'breakfast';
  if (hour >= 10 && hour < 15) return 'lunch';
  if (hour >= 15 && hour < 21) return 'dinner';
  return 'snack';
}

function roundOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

export function MealsPage({ selectedDate, onNavigate }: MealsPageProps) {
  const settings = useSettingsStore((state) => state.settings);
  const aiReady = hasValidAiKey(settings.ai);

  const [mealType, setMealType] = useState<MealType>(() => getDefaultMealSlot());
  const [mode, setMode] = useState<MealLoggerMode>(() => (aiReady ? 'ai' : 'library'));
  const [toast, setToast] = useState<string | null>(null);

  // Library search & inline picker state
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<FoodCategory | '全部'>('全部');
  const [expandedFoodId, setExpandedFoodId] = useState<string | null>(null);
  const [pickerGrams, setPickerGrams] = useState<number>(100);
  const [pickerSaveFav, setPickerSaveFav] = useState(false);
  const [showAllLibrary, setShowAllLibrary] = useState(false);

  // Manual quick entry state
  const [manualTitle, setManualTitle] = useState('');
  const [manualPortion, setManualPortion] = useState('');
  const [manualProtein, setManualProtein] = useState('');
  const [manualCarbs, setManualCarbs] = useState('');
  const [manualFat, setManualFat] = useState('');
  const [manualCalories, setManualCalories] = useState('');
  const [autoCalcCalories, setAutoCalcCalories] = useState(true);
  const [manualSaveFav, setManualSaveFav] = useState(false);
  const [manualError, setManualError] = useState<string | null>(null);
  const [submittingManual, setSubmittingManual] = useState(false);

  const favorites = useLiveQuery(() => favoriteRepo.listActive(), []) ?? [];
  const dailyMeals = useLiveQuery(() => mealRepo.listByDate(selectedDate), [selectedDate]) ?? [];

  const favoriteNameSet = useMemo(
    () => new Set(favorites.map((f) => f.name.trim().toLowerCase())),
    [favorites]
  );

  const dailyTotals = useMemo(() => {
    const calories = Math.round(dailyMeals.reduce((sum, m) => sum + m.calories, 0));
    const proteinG = roundOneDecimal(dailyMeals.reduce((sum, m) => sum + m.proteinG, 0));
    const carbsG = roundOneDecimal(dailyMeals.reduce((sum, m) => sum + m.carbsG, 0));
    const fatG = roundOneDecimal(dailyMeals.reduce((sum, m) => sum + m.fatG, 0));
    return { calories, proteinG, carbsG, fatG };
  }, [dailyMeals]);

  const filteredPresetFoods = useMemo(
    () =>
      searchPresetFoods(
        searchQuery,
        selectedCategory === '全部' ? undefined : selectedCategory
      ),
    [searchQuery, selectedCategory]
  );

  const visiblePresetFoods = useMemo(() => {
    if (showAllLibrary || searchQuery.trim() || selectedCategory !== '全部') {
      return filteredPresetFoods;
    }
    return filteredPresetFoods.slice(0, 36);
  }, [filteredPresetFoods, showAllLibrary, searchQuery, selectedCategory]);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(null), 3000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const showToast = (message: string) => {
    setToast(message);
  };

  // Auto-calculate manual calories when enabled
  const updateManualMacro = (field: 'protein' | 'carbs' | 'fat', rawValue: string) => {
    const nextP = field === 'protein' ? rawValue : manualProtein;
    const nextC = field === 'carbs' ? rawValue : manualCarbs;
    const nextF = field === 'fat' ? rawValue : manualFat;
    if (field === 'protein') setManualProtein(rawValue);
    if (field === 'carbs') setManualCarbs(rawValue);
    if (field === 'fat') setManualFat(rawValue);

    if (autoCalcCalories) {
      const p = Math.max(0, Number(nextP) || 0);
      const c = Math.max(0, Number(nextC) || 0);
      const f = Math.max(0, Number(nextF) || 0);
      if (nextP || nextC || nextF) {
        setManualCalories(String(Math.round(4 * p + 4 * c + 9 * f)));
      }
    }
  };

  const handleCalculateCaloriesFromMacros = () => {
    const p = Math.max(0, Number(manualProtein) || 0);
    const c = Math.max(0, Number(manualCarbs) || 0);
    const f = Math.max(0, Number(manualFat) || 0);
    setManualCalories(String(Math.round(4 * p + 4 * c + 9 * f)));
  };

  const handleSelectFoodCard = (item: PresetFoodItem) => {
    if (expandedFoodId === item.id) {
      setExpandedFoodId(null);
      return;
    }
    setExpandedFoodId(item.id);
    setPickerGrams(item.defaultServingGrams);
    setPickerSaveFav(false);
  };

  const handleLogPresetFood = async (item: PresetFoodItem) => {
    const safeGrams = Math.max(1, Math.round(pickerGrams) || item.defaultServingGrams);
    const scaled = scalePresetFoodByGrams(item, safeGrams);
    const portionNote =
      safeGrams === item.defaultServingGrams
        ? `${item.defaultServingLabel} (${safeGrams}g)`
        : `${safeGrams}g`;

    await mealRepo.add({
      date: selectedDate,
      mealType,
      title: item.name,
      portionNote,
      calories: scaled.calories,
      proteinG: scaled.proteinG,
      carbsG: scaled.carbsG,
      fatG: scaled.fatG,
      items: [
        {
          name: item.name,
          amountDesc: portionNote,
          calories: scaled.calories,
          proteinG: scaled.proteinG,
          carbsG: scaled.carbsG,
          fatG: scaled.fatG
        }
      ],
      source: 'preset'
    });

    if (pickerSaveFav) {
      await favoriteRepo.add({
        name: item.name,
        defaultPortionDesc: portionNote,
        calories: scaled.calories,
        proteinG: scaled.proteinG,
        carbsG: scaled.carbsG,
        fatG: scaled.fatG
      });
    }

    setExpandedFoodId(null);
    setPickerSaveFav(false);
    showToast(
      pickerSaveFav
        ? `已记入「${item.name}」(${scaled.calories} kcal) 并加入常吃`
        : `已记入「${item.name}」(${scaled.calories} kcal)`
    );
  };

  const handleQuickLogFavorite = async (fav: FavoriteFood) => {
    await mealRepo.add({
      date: selectedDate,
      mealType,
      title: fav.name,
      portionNote: fav.defaultPortionDesc,
      calories: fav.calories,
      proteinG: fav.proteinG,
      carbsG: fav.carbsG,
      fatG: fav.fatG,
      items: [],
      source: 'favorite'
    });
    showToast(`已记入常吃「${fav.name}」(${fav.calories} kcal)`);
  };

  const handleManualSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submittingManual) return;

    const title = manualTitle.trim();
    if (!title) {
      setManualError('请输入食物或餐食名称');
      return;
    }

    const proteinG = Math.max(0, roundOneDecimal(Number(manualProtein) || 0));
    const carbsG = Math.max(0, roundOneDecimal(Number(manualCarbs) || 0));
    const fatG = Math.max(0, roundOneDecimal(Number(manualFat) || 0));
    const parsedCalories = Number(manualCalories);
    const calories =
      manualCalories.trim() !== '' && Number.isFinite(parsedCalories) && parsedCalories >= 0
        ? Math.round(parsedCalories)
        : Math.round(4 * proteinG + 4 * carbsG + 9 * fatG);

    if (calories <= 0 && proteinG === 0 && carbsG === 0 && fatG === 0) {
      setManualError('请填写热量或三大营养素数值');
      return;
    }

    const portionNote = manualPortion.trim() || '1份';

    try {
      setSubmittingManual(true);
      setManualError(null);
      await mealRepo.add({
        date: selectedDate,
        mealType,
        title,
        portionNote,
        calories,
        proteinG,
        carbsG,
        fatG,
        items: [],
        source: 'manual'
      });

      if (manualSaveFav) {
        await favoriteRepo.add({
          name: title,
          defaultPortionDesc: portionNote,
          calories,
          proteinG,
          carbsG,
          fatG
        });
      }

      setManualTitle('');
      setManualPortion('');
      setManualProtein('');
      setManualCarbs('');
      setManualFat('');
      setManualCalories('');
      setManualSaveFav(false);
      showToast(
        manualSaveFav
          ? `已记入「${title}」(${calories} kcal) 并加入常吃`
          : `已记入「${title}」(${calories} kcal)`
      );
    } finally {
      setSubmittingManual(false);
    }
  };

  const handleStarMealToFavorites = async (meal: MealLog) => {
    await favoriteRepo.add({
      name: meal.title,
      defaultPortionDesc: meal.portionNote || '1份',
      calories: meal.calories,
      proteinG: meal.proteinG,
      carbsG: meal.carbsG,
      fatG: meal.fatG
    });
    showToast(`已将「${meal.title}」加入我的常吃`);
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Transient Green Toast */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-40 max-w-[92vw] inline-flex items-center gap-2 rounded-full bg-emerald-600 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-lg shadow-emerald-600/30"
        >
          <Check className="h-4 w-4 shrink-0" />
          <span className="truncate">{toast}</span>
        </div>
      )}

      {/* Top Bar: Date + Meal Slot Selector */}
      <section className="rounded-2xl bg-white border border-slate-200/70 shadow-sm p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <Utensils className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-base font-bold text-slate-900">记录饮食</h1>
              <div className="inline-flex items-center gap-1 text-xs text-slate-500 tabular-nums">
                <Calendar className="h-3.5 w-3.5 text-emerald-600" />
                <span>{formatDisplayDate(selectedDate)}</span>
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-emerald-50/70 border border-emerald-200/60 px-3 py-1.5 text-right tabular-nums">
            <div className="text-[11px] text-emerald-700 font-medium">当日已摄入</div>
            <div className="text-sm font-bold text-emerald-800">{dailyTotals.calories} kcal</div>
          </div>
        </div>

        {/* 4 Meal Slot Pills */}
        <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label="餐次选择">
          {MEAL_SLOTS.map((slot) => {
            const active = mealType === slot.id;
            return (
              <button
                key={slot.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setMealType(slot.id)}
                className={`rounded-xl py-2 text-xs sm:text-sm font-semibold transition cursor-pointer ${
                  active
                    ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/20'
                    : 'bg-slate-100/90 text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                }`}
              >
                {slot.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* 3 Mode Tabs */}
      <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-slate-200/70 p-1">
        <button
          type="button"
          onClick={() => setMode('ai')}
          className={`flex items-center justify-center gap-1.5 rounded-xl px-2 py-2.5 text-xs sm:text-sm font-semibold transition cursor-pointer ${
            mode === 'ai'
              ? 'bg-white text-emerald-700 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Sparkles className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
          <span className="truncate">AI 识菜</span>
        </button>

        <button
          type="button"
          onClick={() => setMode('library')}
          className={`flex items-center justify-center gap-1.5 rounded-xl px-2 py-2.5 text-xs sm:text-sm font-semibold transition cursor-pointer ${
            mode === 'library'
              ? 'bg-white text-emerald-700 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <BookOpen className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
          <span className="truncate">常吃与食物库</span>
        </button>

        <button
          type="button"
          onClick={() => setMode('manual')}
          className={`flex items-center justify-center gap-1.5 rounded-xl px-2 py-2.5 text-xs sm:text-sm font-semibold transition cursor-pointer ${
            mode === 'manual'
              ? 'bg-white text-emerald-700 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <PenLine className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
          <span className="truncate">手动快记</span>
        </button>
      </div>

      {/* Mode Content */}
      {mode === 'ai' && (
        <AiMealAnalyzer
          selectedDate={selectedDate}
          mealType={mealType}
          onSaved={showToast}
          onSwitchToLibrary={() => setMode('library')}
          onOpenSettings={() => onNavigate('coach', 'settings')}
        />
      )}

      {mode === 'library' && (
        <div className="space-y-4">
          {/* Favorites Section */}
          <section className="rounded-2xl bg-white border border-slate-200/70 shadow-sm p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Star className="h-4 w-4 text-amber-500 fill-amber-400" />
                <h2 className="text-sm font-semibold text-slate-900">我的常吃</h2>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 tabular-nums">
                  {favorites.length} 项
                </span>
              </div>
              <span className="text-[11px] text-slate-400">
                一键记入「{MEAL_TYPE_LABELS[mealType]}」
              </span>
            </div>

            {favorites.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-3.5 py-3 text-xs text-slate-500">
                暂无常吃收藏。在下方食物库或当日记录中点击星标收藏，下次可一键入账。
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {favorites.map((fav) => (
                  <div
                    key={fav.id}
                    className="flex items-center justify-between gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50/50 px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 truncate">
                        {fav.name}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-slate-500 tabular-nums">
                        <span>{fav.defaultPortionDesc}</span>
                        <span className="font-semibold text-emerald-700">{fav.calories} kcal</span>
                        <span>
                          蛋{fav.proteinG} · 碳{fav.carbsG} · 脂{fav.fatG}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleQuickLogFavorite(fav)}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] px-2.5 py-1.5 text-xs font-semibold text-white transition cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        记入
                      </button>
                      <button
                        type="button"
                        onClick={() => void favoriteRepo.softDelete(fav.id)}
                        aria-label={`移除常吃 ${fav.name}`}
                        className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Built-in 130+ Chinese Foods Library */}
          <section className="rounded-2xl bg-white border border-slate-200/70 shadow-sm p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-emerald-600" />
                <h2 className="text-sm font-semibold text-slate-900">
                  内置 {PRESET_FOODS.length} 种中式常见食物库
                </h2>
              </div>
              <span className="text-xs text-slate-500 tabular-nums">
                匹配 {filteredPresetFoods.length} 种
              </span>
            </div>

            {/* Search Input */}
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="搜索食物名称、别名，如 番茄炒蛋 / 米饭 / 鸡胸肉"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-9 pr-9 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="清空搜索"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 flex h-6 w-6 items-center justify-center rounded-full text-slate-400 hover:bg-slate-200/70 hover:text-slate-600 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Horizontal Scrollable Category Chips */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1">
              {(['全部', ...FOOD_CATEGORIES] as const).map((category) => {
                const active = selectedCategory === category;
                return (
                  <button
                    key={category}
                    type="button"
                    onClick={() => {
                      setSelectedCategory(category);
                      setShowAllLibrary(false);
                    }}
                    className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                      active
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                    }`}
                  >
                    {category}
                  </button>
                );
              })}
            </div>

            {/* Food List */}
            {filteredPresetFoods.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 py-8 px-4 text-center space-y-2">
                <p className="text-sm font-medium text-slate-700">没有找到匹配的内置食物</p>
                <p className="text-xs text-slate-500">
                  试试换个关键词，或切换到「手动快记」/「AI 识菜」记录。
                </p>
                <button
                  type="button"
                  onClick={() => setMode('manual')}
                  className="mt-1 inline-flex items-center gap-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white transition cursor-pointer"
                >
                  <PenLine className="h-3.5 w-3.5" />
                  去手动快记
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                {visiblePresetFoods.map((item) => {
                  const isExpanded = expandedFoodId === item.id;
                  const defaultScaled = scalePresetFoodByGrams(item, item.defaultServingGrams);
                  const liveScaled = isExpanded ? scalePresetFoodByGrams(item, pickerGrams) : null;
                  const halfServingGrams = Math.max(10, Math.round(item.defaultServingGrams * 0.5));

                  return (
                    <div
                      key={item.id}
                      className={`rounded-xl border transition ${
                        isExpanded
                          ? 'border-emerald-300 bg-emerald-50/30 shadow-sm'
                          : 'border-slate-200/70 bg-white hover:border-slate-300'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleSelectFoodCard(item)}
                        className="w-full px-3.5 py-3 flex items-center justify-between gap-2 text-left cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-semibold text-slate-900">
                              {item.name}
                            </span>
                            <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                              {item.category}
                            </span>
                          </div>
                          <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
                            {item.defaultServingLabel} ({item.defaultServingGrams}g) ·{' '}
                            {item.caloriesPer100g} kcal/100g
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <div className="text-right tabular-nums">
                            <div className="text-sm font-bold text-emerald-700">
                              {defaultScaled.calories}
                            </div>
                            <div className="text-[10px] text-slate-400">kcal/份</div>
                          </div>
                          {isExpanded ? (
                            <ChevronUp className="h-4 w-4 text-emerald-600" />
                          ) : (
                            <ChevronDown className="h-4 w-4 text-slate-400" />
                          )}
                        </div>
                      </button>

                      {/* Inline Portion Picker */}
                      {isExpanded && liveScaled && (
                        <div className="border-t border-emerald-200/70 px-3.5 py-3.5 space-y-3 bg-white/80 rounded-b-xl">
                          {/* Quick Preset Buttons */}
                          <div className="flex flex-wrap gap-1.5">
                            {[
                              { label: `0.5份 (${halfServingGrams}g)`, grams: halfServingGrams },
                              {
                                label: `1份 (${item.defaultServingGrams}g)`,
                                grams: item.defaultServingGrams
                              },
                              { label: '100g', grams: 100 },
                              { label: '200g', grams: 200 }
                            ].map((opt) => (
                              <button
                                key={opt.label}
                                type="button"
                                onClick={() => setPickerGrams(opt.grams)}
                                className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold tabular-nums transition cursor-pointer ${
                                  pickerGrams === opt.grams
                                    ? 'bg-emerald-600 text-white'
                                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80'
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>

                          {/* Custom Grams & Live Macro Preview */}
                          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                            <div className="relative w-full sm:w-36 shrink-0">
                              <input
                                type="number"
                                inputMode="numeric"
                                min={1}
                                max={3000}
                                value={pickerGrams}
                                onChange={(e) =>
                                  setPickerGrams(Math.max(0, Number(e.target.value) || 0))
                                }
                                aria-label="自定义克重"
                                className="w-full rounded-xl border border-slate-200 bg-white pl-3 pr-10 py-2 text-sm font-bold text-slate-900 tabular-nums focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                              />
                              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                                克 g
                              </span>
                            </div>

                            <div className="flex-1 grid grid-cols-4 gap-1.5 rounded-xl bg-slate-50 border border-slate-200/70 p-2 text-center tabular-nums">
                              <div>
                                <div className="text-[10px] text-slate-400">热量</div>
                                <div className="text-xs sm:text-sm font-bold text-slate-900">
                                  {liveScaled.calories}
                                </div>
                              </div>
                              <div>
                                <div className="text-[10px] text-emerald-600">蛋白质</div>
                                <div className="text-xs sm:text-sm font-bold text-emerald-700">
                                  {liveScaled.proteinG}g
                                </div>
                              </div>
                              <div>
                                <div className="text-[10px] text-amber-600">碳水</div>
                                <div className="text-xs sm:text-sm font-bold text-amber-700">
                                  {liveScaled.carbsG}g
                                </div>
                              </div>
                              <div>
                                <div className="text-[10px] text-rose-600">脂肪</div>
                                <div className="text-xs sm:text-sm font-bold text-rose-700">
                                  {liveScaled.fatG}g
                                </div>
                              </div>
                            </div>
                          </div>

                          {/* Star toggle & Log CTA */}
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-0.5">
                            <button
                              type="button"
                              onClick={() => setPickerSaveFav((prev) => !prev)}
                              className={`inline-flex items-center justify-center sm:justify-start gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition cursor-pointer ${
                                pickerSaveFav
                                  ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                              }`}
                            >
                              <Star
                                className={`h-3.5 w-3.5 ${
                                  pickerSaveFav ? 'text-amber-500 fill-amber-400' : 'text-slate-400'
                                }`}
                              />
                              同时加入我的常吃
                            </button>

                            <button
                              type="button"
                              onClick={() => void handleLogPresetFood(item)}
                              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-sm shadow-emerald-600/20 transition cursor-pointer"
                            >
                              <Plus className="h-4 w-4" />
                              记入本餐 ({liveScaled.calories} kcal)
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}

                {!showAllLibrary &&
                  !searchQuery.trim() &&
                  selectedCategory === '全部' &&
                  filteredPresetFoods.length > visiblePresetFoods.length && (
                    <button
                      type="button"
                      onClick={() => setShowAllLibrary(true)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 py-2.5 text-xs font-semibold text-slate-600 transition cursor-pointer"
                    >
                      展开全部 {filteredPresetFoods.length} 种内置食物（还有{' '}
                      {filteredPresetFoods.length - visiblePresetFoods.length} 种）
                    </button>
                  )}
              </div>
            )}
          </section>
        </div>
      )}

      {mode === 'manual' && (
        <form
          onSubmit={handleManualSubmit}
          className="rounded-2xl bg-white border border-slate-200/70 shadow-sm p-4 sm:p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <PenLine className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-slate-900">手动录入营养成分</h2>
                <p className="text-xs text-slate-500">
                  适合对照包装营养成分表直接记入「{MEAL_TYPE_LABELS[mealType]}」
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="manual-title" className="block text-xs font-medium text-slate-600">
                食物名称 *
              </label>
              <input
                id="manual-title"
                type="text"
                value={manualTitle}
                onChange={(e) => setManualTitle(e.target.value)}
                placeholder="例如：全家鸡肉全麦三明治"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="manual-portion" className="block text-xs font-medium text-slate-600">
                份量备注
              </label>
              <input
                id="manual-portion"
                type="text"
                value={manualPortion}
                onChange={(e) => setManualPortion(e.target.value)}
                placeholder="例如：1袋 150g（默认 1份）"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>
          </div>

          {/* Macros Inputs */}
          <div className="grid grid-cols-3 gap-2.5">
            <div className="space-y-1">
              <label htmlFor="manual-protein" className="block text-xs font-medium text-emerald-700">
                蛋白质 (g)
              </label>
              <input
                id="manual-protein"
                type="number"
                inputMode="decimal"
                min={0}
                step={0.1}
                value={manualProtein}
                onChange={(e) => updateManualMacro('protein', e.target.value)}
                placeholder="0"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm font-semibold text-slate-900 tabular-nums focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="manual-carbs" className="block text-xs font-medium text-amber-700">
                碳水 (g)
              </label>
              <input
                id="manual-carbs"
                type="number"
                inputMode="decimal"
                min={0}
                step={0.1}
                value={manualCarbs}
                onChange={(e) => updateManualMacro('carbs', e.target.value)}
                placeholder="0"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm font-semibold text-slate-900 tabular-nums focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="manual-fat" className="block text-xs font-medium text-rose-700">
                脂肪 (g)
              </label>
              <input
                id="manual-fat"
                type="number"
                inputMode="decimal"
                min={0}
                step={0.1}
                value={manualFat}
                onChange={(e) => updateManualMacro('fat', e.target.value)}
                placeholder="0"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm font-semibold text-slate-900 tabular-nums focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>
          </div>

          {/* Calories + 1-click macro formula button */}
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 space-y-2.5">
            <div className="flex flex-col sm:flex-row sm:items-end gap-2.5">
              <div className="flex-1 space-y-1">
                <label
                  htmlFor="manual-calories"
                  className="block text-xs font-medium text-slate-700"
                >
                  总热量 (kcal)
                </label>
                <input
                  id="manual-calories"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={1}
                  value={manualCalories}
                  onChange={(e) => {
                    setAutoCalcCalories(false);
                    setManualCalories(e.target.value);
                  }}
                  placeholder="可直接填，或按三大营养素推算"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-bold text-slate-900 tabular-nums focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>

              <button
                type="button"
                onClick={handleCalculateCaloriesFromMacros}
                className="shrink-0 inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 px-3.5 py-2 text-xs font-semibold text-emerald-700 transition cursor-pointer"
              >
                <Calculator className="h-3.5 w-3.5" />
                按三大营养素推算热量
              </button>
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-slate-500 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={autoCalcCalories}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setAutoCalcCalories(checked);
                  if (checked) handleCalculateCaloriesFromMacros();
                }}
                className="h-3.5 w-3.5 rounded border-slate-300 accent-emerald-600"
              />
              输入蛋白/碳水/脂肪时自动按 4×蛋 + 4×碳 + 9×脂 填充热量
            </label>
          </div>

          {manualError && (
            <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              {manualError}
            </p>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={manualSaveFav}
                onChange={(e) => setManualSaveFav(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 accent-emerald-600"
              />
              <Star className="h-3.5 w-3.5 text-amber-500" />
              同时加入我的常吃
            </label>

            <button
              type="submit"
              disabled={submittingManual}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 px-5 py-2.5 text-sm font-semibold text-white shadow-sm shadow-emerald-600/20 transition cursor-pointer"
            >
              <Check className="h-4 w-4" />
              {submittingManual ? '保存中...' : `记入${MEAL_TYPE_LABELS[mealType]}`}
            </button>
          </div>
        </form>
      )}

      {/* Bottom Section: Daily Logged Meals List */}
      <section className="rounded-2xl bg-white border border-slate-200/70 shadow-sm p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Utensils className="h-4 w-4 text-emerald-600" />
            <h2 className="text-sm sm:text-base font-semibold text-slate-900">当日已记录饮食</h2>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 tabular-nums">
              {dailyMeals.length} 笔
            </span>
          </div>
          <div className="text-xs text-slate-500 tabular-nums">
            <span className="font-semibold text-emerald-700">{dailyTotals.calories} kcal</span>
            <span className="mx-1.5 text-slate-300">|</span>
            <span>
              蛋{dailyTotals.proteinG}g · 碳{dailyTotals.carbsG}g · 脂{dailyTotals.fatG}g
            </span>
          </div>
        </div>

        {dailyMeals.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-6 text-center text-xs text-slate-500">
            这一天还没有记录任何饮食，选择上方方式快速记一餐吧。
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {dailyMeals.map((meal) => {
              const alreadyFavorited = favoriteNameSet.has(meal.title.trim().toLowerCase());
              return (
                <li
                  key={meal.id}
                  className="py-3 first:pt-1 last:pb-0 flex items-start justify-between gap-2.5"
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
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <div className="text-right tabular-nums mr-1">
                      <div className="text-sm font-bold text-slate-900">{meal.calories}</div>
                      <div className="text-[11px] text-slate-400">kcal</div>
                    </div>

                    <button
                      type="button"
                      onClick={() => void handleStarMealToFavorites(meal)}
                      aria-label={`收藏 ${meal.title} 到常吃`}
                      title={alreadyFavorited ? '再次收藏到常吃' : '收藏到我的常吃'}
                      className={`flex h-8 w-8 items-center justify-center rounded-lg transition cursor-pointer ${
                        alreadyFavorited
                          ? 'text-amber-500 bg-amber-50 hover:bg-amber-100'
                          : 'text-slate-400 hover:bg-amber-50 hover:text-amber-500'
                      }`}
                    >
                      <Star className={`h-4 w-4 ${alreadyFavorited ? 'fill-amber-400' : ''}`} />
                    </button>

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
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
