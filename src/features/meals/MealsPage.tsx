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
import { sodiumToSaltGrams } from '../../domain/energy';
import {
  FOOD_CATEGORIES,
  PRESET_FOODS,
  isHighPotassiumFood,
  scalePresetFoodByGrams,
  searchPresetFoods,
  type FoodCategory,
  type PresetFoodItem,
  type WeightBasis,
  type WeightBasisFilter
} from '../../domain/presetFoods';
import { hasValidAiKey, useSettingsStore } from '../../settings/settingsStore';
import type {
  FavoriteFood,
  MealLog,
  MealSource,
  MealSubItem,
  MealType,
  UserProfile,
  WorkoutTimingTag
} from '../../types/models';
import { formatDisplayDate } from '../../utils/date';
import { AiMealAnalyzer } from './AiMealAnalyzer';
import { RecommendedMealsPanel } from './RecommendedMealsPanel';

export interface MealsPageProps {
  selectedDate: string;
  profile: UserProfile;
  onNavigate: (tab: AppTab, subAction?: string) => void;
}

type MealLoggerMode = 'recommend' | 'library' | 'ai' | 'manual';

const TIMING_TAG_OPTIONS: Array<{ id: WorkoutTimingTag; label: string }> = [
  { id: 'regular', label: '常规餐' },
  { id: 'pre_workout', label: '⚡ 练前餐' },
  { id: 'post_workout', label: '💪 练后黄金窗' },
  { id: 'before_bed', label: '🌙 睡前餐' }
];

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
  manual: '手动',
  recipe: '推荐食谱'
};

const BASIS_FILTER_OPTIONS: Array<{ id: WeightBasisFilter; label: string }> = [
  { id: 'all', label: '全部' },
  { id: 'raw', label: '🔥 备赛生重(0油盐)' },
  { id: 'condiment', label: '🧂 油盐酱料(精确到克)' },
  { id: 'cooked', label: '🍲 熟食与外食' }
];

const WEIGHT_BASIS_BADGES: Record<WeightBasis, { label: string; className: string }> = {
  raw: {
    label: '生重 · 0油0盐',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200/70'
  },
  condiment: {
    label: '调味料 · 精确到克',
    className: 'bg-violet-50 text-violet-700 border-violet-200/70'
  },
  cooked_plain: {
    label: '熟重 · 无油盐',
    className: 'bg-sky-50 text-sky-700 border-sky-200/70'
  },
  cooked_seasoned: {
    label: '熟重 · 含常规油盐',
    className: 'bg-amber-50 text-amber-700 border-amber-200/70'
  },
  packaged: {
    label: '成品 / 包装',
    className: 'bg-slate-100 text-slate-600 border-slate-200/70'
  }
};

const CONDIMENT_QUICK_GRAMS = [0.5, 1, 2, 3, 5, 10, 15] as const;
const RAW_QUICK_GRAMS = [50, 100, 150, 200, 250, 300] as const;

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

function formatGramsLabel(grams: number): string {
  const rounded = roundOneDecimal(grams);
  return `${Number.isInteger(rounded) ? rounded : rounded.toFixed(1)}g`;
}

function formatPresetPortionNote(item: PresetFoodItem, grams: number): string {
  const gramLabel = formatGramsLabel(grams);
  switch (item.weightBasis) {
    case 'raw':
      return `${gramLabel} (生重·纯食材)`;
    case 'condiment':
      return `${gramLabel} (调味料)`;
    case 'cooked_plain':
      return `${gramLabel} (熟重·无油)`;
    case 'cooked_seasoned':
      return `${gramLabel} (熟重·含油盐)`;
    case 'packaged':
    default:
      return grams === item.defaultServingGrams
        ? `${item.defaultServingLabel} (${gramLabel})`
        : gramLabel;
  }
}

export function MealsPage({ selectedDate, profile, onNavigate }: MealsPageProps) {
  const settings = useSettingsStore((state) => state.settings);
  const aiReady = hasValidAiKey(settings.ai);

  const [mealType, setMealType] = useState<MealType>(() => getDefaultMealSlot());
  const [timingTag, setTimingTag] = useState<WorkoutTimingTag>('regular');
  const [mode, setMode] = useState<MealLoggerMode>(() => (aiReady ? 'ai' : 'library'));
  const [toast, setToast] = useState<string | null>(null);

  // Library search & inline picker state
  const [basisFilter, setBasisFilter] = useState<WeightBasisFilter>('all');
  const [onlyHighPotassium, setOnlyHighPotassium] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<FoodCategory | '全部'>('全部');
  const [expandedFoodId, setExpandedFoodId] = useState<string | null>(null);
  const [pickerGramsInput, setPickerGramsInput] = useState<string>('100');
  const [pickerSaveFav, setPickerSaveFav] = useState(false);
  const [showAllLibrary, setShowAllLibrary] = useState(false);

  // Meal-prep bowl combiner state
  const [prepBowlItems, setPrepBowlItems] = useState<MealSubItem[]>([]);
  const [prepBowlTitle, setPrepBowlTitle] = useState('');
  const [prepBowlSaveFav, setPrepBowlSaveFav] = useState(false);
  const [savingPrepBowl, setSavingPrepBowl] = useState(false);

  // Manual quick entry state
  const [manualTitle, setManualTitle] = useState('');
  const [manualPortion, setManualPortion] = useState('');
  const [manualProtein, setManualProtein] = useState('');
  const [manualCarbs, setManualCarbs] = useState('');
  const [manualFat, setManualFat] = useState('');
  const [manualCalories, setManualCalories] = useState('');
  const [manualSodiumMg, setManualSodiumMg] = useState('');
  const [manualSaltG, setManualSaltG] = useState('');
  const [manualPotassiumMg, setManualPotassiumMg] = useState('');
  const [autoCalcCalories, setAutoCalcCalories] = useState(true);
  const [manualSaveFav, setManualSaveFav] = useState(false);
  const [manualError, setManualError] = useState<string | null>(null);
  const [submittingManual, setSubmittingManual] = useState(false);

  const pickerGrams = useMemo(() => {
    const parsed = Number(pickerGramsInput);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  }, [pickerGramsInput]);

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
    const fiberG = roundOneDecimal(dailyMeals.reduce((sum, m) => sum + (m.fiberG ?? 0), 0));
    const sodiumMg = Math.round(dailyMeals.reduce((sum, m) => sum + (m.sodiumMg ?? 0), 0));
    const potassiumMg = Math.round(dailyMeals.reduce((sum, m) => sum + (m.potassiumMg ?? 0), 0));
    return { calories, proteinG, carbsG, fatG, fiberG, sodiumMg, potassiumMg };
  }, [dailyMeals]);

  const prepBowlTotals = useMemo(() => {
    const calories = Math.round(prepBowlItems.reduce((sum, item) => sum + item.calories, 0));
    const proteinG = roundOneDecimal(prepBowlItems.reduce((sum, item) => sum + item.proteinG, 0));
    const carbsG = roundOneDecimal(prepBowlItems.reduce((sum, item) => sum + item.carbsG, 0));
    const fatG = roundOneDecimal(prepBowlItems.reduce((sum, item) => sum + item.fatG, 0));
    const fiberG = roundOneDecimal(
      prepBowlItems.reduce((sum, item) => sum + (item.fiberG ?? 0), 0)
    );
    const sodiumMg = Math.round(prepBowlItems.reduce((sum, item) => sum + (item.sodiumMg ?? 0), 0));
    const potassiumMg = Math.round(
      prepBowlItems.reduce((sum, item) => sum + (item.potassiumMg ?? 0), 0)
    );
    return { calories, proteinG, carbsG, fatG, fiberG, sodiumMg, potassiumMg };
  }, [prepBowlItems]);

  const defaultPrepBowlTitle = useMemo(() => {
    if (prepBowlItems.length === 0) return '';
    if (prepBowlItems.length === 1) return `自制备餐：${prepBowlItems[0].name}`;
    return `自制备餐：${prepBowlItems[0].name}等 ${prepBowlItems.length} 项`;
  }, [prepBowlItems]);

  const highPotassiumTotalCount = useMemo(
    () => PRESET_FOODS.filter(isHighPotassiumFood).length,
    []
  );

  const filteredPresetFoods = useMemo(() => {
    const base = searchPresetFoods(
      searchQuery,
      selectedCategory === '全部' ? undefined : selectedCategory,
      basisFilter
    );
    return onlyHighPotassium ? base.filter(isHighPotassiumFood) : base;
  }, [searchQuery, selectedCategory, basisFilter, onlyHighPotassium]);

  const globalQueryMatchesCount = useMemo(() => {
    if (
      filteredPresetFoods.length > 0 ||
      !searchQuery.trim() ||
      (selectedCategory === '全部' && basisFilter === 'all' && !onlyHighPotassium)
    ) {
      return 0;
    }
    return searchPresetFoods(searchQuery, undefined, 'all').length;
  }, [filteredPresetFoods.length, searchQuery, selectedCategory, basisFilter, onlyHighPotassium]);

  const visiblePresetFoods = useMemo(() => {
    if (
      showAllLibrary ||
      searchQuery.trim() ||
      selectedCategory !== '全部' ||
      basisFilter !== 'all' ||
      onlyHighPotassium
    ) {
      return filteredPresetFoods;
    }
    return filteredPresetFoods.slice(0, 36);
  }, [filteredPresetFoods, showAllLibrary, searchQuery, selectedCategory, basisFilter, onlyHighPotassium]);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(null), 3000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const showToast = (message: string) => {
    setToast(message);
  };

  const handleLoadRecipeIntoPrepBowl = (
    title: string,
    items: MealSubItem[],
    recipeTimingTag: WorkoutTimingTag
  ) => {
    setPrepBowlTitle(title);
    setPrepBowlItems(items.map((item) => ({ ...item })));
    if (recipeTimingTag !== 'regular') {
      setTimingTag(recipeTimingTag);
    }
    setMode('library');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    showToast('已装入备餐拼盘，可自由增减食材或微调克数后合并入账');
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
    setPickerGramsInput(String(item.defaultServingGrams));
    setPickerSaveFav(false);
  };

  const getSafePickerGrams = (item: PresetFoodItem): number => {
    if (item.weightBasis === 'condiment') {
      const parsed = roundOneDecimal(pickerGrams);
      return parsed > 0 ? Math.max(0.1, parsed) : item.defaultServingGrams;
    }
    const parsed = Math.round(pickerGrams);
    return parsed > 0 ? Math.max(1, parsed) : item.defaultServingGrams;
  };

  const handleAddToPrepBowl = (item: PresetFoodItem) => {
    const safeGrams = getSafePickerGrams(item);
    const scaled = scalePresetFoodByGrams(item, safeGrams);
    const amountDesc = formatGramsLabel(safeGrams);

    const nextSubItem: MealSubItem = {
      name: item.name,
      amountDesc,
      calories: scaled.calories,
      proteinG: scaled.proteinG,
      carbsG: scaled.carbsG,
      fatG: scaled.fatG,
      fiberG: scaled.fiberG,
      sodiumMg: scaled.sodiumMg,
      potassiumMg: scaled.potassiumMg
    };

    setPrepBowlItems((prev) => [...prev, nextSubItem]);
    setExpandedFoodId(null);
    showToast(`已加入备餐拼盘：${item.name} ${amountDesc}`);
  };

  const handleRemovePrepBowlItem = (index: number) => {
    setPrepBowlItems((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleClearPrepBowl = () => {
    setPrepBowlItems([]);
    setPrepBowlTitle('');
    setPrepBowlSaveFav(false);
  };

  const handleCommitPrepBowl = async () => {
    if (prepBowlItems.length === 0 || savingPrepBowl) return;
    const finalTitle = prepBowlTitle.trim() || defaultPrepBowlTitle;
    const portionNote = `自制拼餐 ${prepBowlItems.length} 项`;
    const copiedItems = prepBowlItems.map((sub) => ({ ...sub }));

    try {
      setSavingPrepBowl(true);
      await mealRepo.add({
        date: selectedDate,
        mealType,
        timingTag,
        title: finalTitle,
        portionNote,
        calories: prepBowlTotals.calories,
        proteinG: prepBowlTotals.proteinG,
        carbsG: prepBowlTotals.carbsG,
        fatG: prepBowlTotals.fatG,
        fiberG: prepBowlTotals.fiberG,
        sodiumMg: prepBowlTotals.sodiumMg,
        potassiumMg: prepBowlTotals.potassiumMg,
        items: copiedItems,
        source: 'preset'
      });

      if (prepBowlSaveFav) {
        await favoriteRepo.add({
          name: finalTitle,
          defaultPortionDesc: portionNote,
          calories: prepBowlTotals.calories,
          proteinG: prepBowlTotals.proteinG,
          carbsG: prepBowlTotals.carbsG,
          fatG: prepBowlTotals.fatG,
          fiberG: prepBowlTotals.fiberG,
          sodiumMg: prepBowlTotals.sodiumMg,
          potassiumMg: prepBowlTotals.potassiumMg,
          timingTag,
          items: copiedItems
        });
      }

      const savedCalories = prepBowlTotals.calories;
      const savedFav = prepBowlSaveFav;
      setPrepBowlItems([]);
      setPrepBowlTitle('');
      setPrepBowlSaveFav(false);
      showToast(
        savedFav
          ? `已合并记入「${finalTitle}」(${savedCalories} kcal) 并存为常吃配方`
          : `已合并记入「${finalTitle}」(${savedCalories} kcal)`
      );
    } finally {
      setSavingPrepBowl(false);
    }
  };

  const handleLogPresetFood = async (item: PresetFoodItem) => {
    const safeGrams = getSafePickerGrams(item);
    const scaled = scalePresetFoodByGrams(item, safeGrams);
    const portionNote = formatPresetPortionNote(item, safeGrams);

    await mealRepo.add({
      date: selectedDate,
      mealType,
      timingTag,
      title: item.name,
      portionNote,
      calories: scaled.calories,
      proteinG: scaled.proteinG,
      carbsG: scaled.carbsG,
      fatG: scaled.fatG,
      fiberG: scaled.fiberG,
      sodiumMg: scaled.sodiumMg,
      potassiumMg: scaled.potassiumMg,
      items: [
        {
          name: item.name,
          amountDesc: formatGramsLabel(safeGrams),
          calories: scaled.calories,
          proteinG: scaled.proteinG,
          carbsG: scaled.carbsG,
          fatG: scaled.fatG,
          fiberG: scaled.fiberG,
          sodiumMg: scaled.sodiumMg,
          potassiumMg: scaled.potassiumMg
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
        fatG: scaled.fatG,
        fiberG: scaled.fiberG,
        sodiumMg: scaled.sodiumMg,
        potassiumMg: scaled.potassiumMg,
        timingTag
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
    const resolvedTimingTag: WorkoutTimingTag =
      timingTag === 'regular' ? (fav.timingTag ?? 'regular') : timingTag;
    await mealRepo.add({
      date: selectedDate,
      mealType,
      timingTag: resolvedTimingTag,
      title: fav.name,
      portionNote: fav.defaultPortionDesc,
      calories: fav.calories,
      proteinG: fav.proteinG,
      carbsG: fav.carbsG,
      fatG: fav.fatG,
      fiberG: fav.fiberG ?? 0,
      sodiumMg: fav.sodiumMg ?? 0,
      potassiumMg: fav.potassiumMg ?? 0,
      items: fav.items ? fav.items.map((sub) => ({ ...sub })) : [],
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
    const sodiumMg = Math.max(0, Math.round(Number(manualSodiumMg) || 0));
    const potassiumMg = Math.max(0, Math.round(Number(manualPotassiumMg) || 0));
    const parsedCalories = Number(manualCalories);
    const calories =
      manualCalories.trim() !== '' && Number.isFinite(parsedCalories) && parsedCalories >= 0
        ? Math.round(parsedCalories)
        : Math.round(4 * proteinG + 4 * carbsG + 9 * fatG);

    if (
      calories <= 0 &&
      proteinG === 0 &&
      carbsG === 0 &&
      fatG === 0 &&
      sodiumMg === 0 &&
      potassiumMg === 0
    ) {
      setManualError('请填写热量、三大营养素或钠/钾含量数值');
      return;
    }

    const portionNote = manualPortion.trim() || '1份';

    try {
      setSubmittingManual(true);
      setManualError(null);
      await mealRepo.add({
        date: selectedDate,
        mealType,
        timingTag,
        title,
        portionNote,
        calories,
        proteinG,
        carbsG,
        fatG,
        sodiumMg,
        potassiumMg,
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
          fatG,
          sodiumMg,
          potassiumMg,
          timingTag
        });
      }

      setManualTitle('');
      setManualPortion('');
      setManualProtein('');
      setManualCarbs('');
      setManualFat('');
      setManualCalories('');
      setManualSodiumMg('');
      setManualSaltG('');
      setManualPotassiumMg('');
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
      fatG: meal.fatG,
      sodiumMg: meal.sodiumMg ?? 0,
      potassiumMg: meal.potassiumMg ?? 0,
      timingTag: meal.timingTag,
      items: meal.items.length > 0 ? meal.items.map((sub) => ({ ...sub })) : undefined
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
            <div className="text-[11px] text-indigo-700 font-medium">
              钠 {dailyTotals.sodiumMg}mg (≈{sodiumToSaltGrams(dailyTotals.sodiumMg)}g盐) ·{' '}
              <span className="text-teal-700">钾 {dailyTotals.potassiumMg}mg</span>
            </div>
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

        {/* Peri-Workout Timing Tag Selector */}
        <div className="space-y-2 pt-0.5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5" role="radiogroup" aria-label="训练时段标签">
            {TIMING_TAG_OPTIONS.map((opt) => {
              const active = timingTag === opt.id;
              const activeClass =
                opt.id === 'pre_workout'
                  ? 'bg-amber-500 text-white border-amber-500 shadow-sm shadow-amber-500/20'
                  : opt.id === 'post_workout'
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm shadow-emerald-600/20'
                    : opt.id === 'before_bed'
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm shadow-indigo-600/20'
                      : 'bg-slate-800 text-white border-slate-800 shadow-sm';
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setTimingTag(opt.id)}
                  className={`rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                    active
                      ? activeClass
                      : 'bg-slate-50 text-slate-600 border-slate-200/80 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {timingTag === 'post_workout' && (
            <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/80 px-3 py-2 text-[11px] sm:text-xs font-medium text-emerald-800">
              💪 练后黄金窗建议：高快碳 + 高纯度蛋白 + 严控脂肪（建议 ≤ 5g）加速糖原回填
            </div>
          )}

          {timingTag === 'pre_workout' && (
            <div className="rounded-xl border border-amber-200/80 bg-amber-50/80 px-3 py-2 text-[11px] sm:text-xs font-medium text-amber-800 leading-relaxed">
              ⚡ 练前 30~60 分钟泵感秘籍：好消化碳水 + 适中蛋白 + 低脂，搭配 0.5~1g 海盐/食盐（约200~400mg钠）与 400ml 水可提升血浆容量，显著增强训练充血与血管泵感！
            </div>
          )}
        </div>
      </section>

      {/* 4 Mode Tabs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 rounded-2xl bg-slate-200/70 p-1">
        <button
          type="button"
          onClick={() => setMode('recommend')}
          className={`flex items-center justify-center gap-1.5 rounded-xl px-2 py-2.5 text-xs sm:text-sm font-semibold transition cursor-pointer ${
            mode === 'recommend'
              ? 'bg-white text-emerald-700 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <span className="truncate">🎯 智能推荐菜</span>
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
      {mode === 'recommend' && (
        <RecommendedMealsPanel
          selectedDate={selectedDate}
          profile={profile}
          mealType={mealType}
          timingTag={timingTag}
          onSelectTimingTag={setTimingTag}
          onLoadIntoPrepBowl={handleLoadRecipeIntoPrepBowl}
          onSaved={showToast}
          onOpenSettings={() => onNavigate('coach', 'settings')}
        />
      )}

      {mode === 'ai' && (
        <AiMealAnalyzer
          selectedDate={selectedDate}
          profile={profile}
          mealType={mealType}
          timingTag={timingTag}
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
                      <div className="flex items-center gap-1.5">
                        <div className="text-sm font-semibold text-slate-900 truncate">
                          {fav.name}
                        </div>
                        {fav.items && fav.items.length > 1 && (
                          <span className="shrink-0 rounded-md bg-emerald-50 border border-emerald-200/70 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700">
                            {fav.items.length}项配方
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-slate-500 tabular-nums">
                        <span>{fav.defaultPortionDesc}</span>
                        <span className="font-semibold text-emerald-700">{fav.calories} kcal</span>
                        <span>
                          蛋{fav.proteinG} · 碳{fav.carbsG} · 脂{fav.fatG}
                        </span>
                        {(fav.sodiumMg ?? 0) > 0 && (
                          <span className="text-indigo-600 font-medium">钠{fav.sodiumMg}mg</span>
                        )}
                        {(fav.potassiumMg ?? 0) > 0 && (
                          <span className="text-teal-700 font-medium">钾{fav.potassiumMg}mg</span>
                        )}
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

          {/* Meal-Prep Bowl Combiner Card */}
          {prepBowlItems.length > 0 && (
            <section className="rounded-2xl bg-white border-2 border-emerald-400/80 shadow-sm p-4 sm:p-5 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm sm:text-base font-bold text-emerald-900">
                  🥣 当前备餐拼盘（已选 {prepBowlItems.length} 项食材与调料）
                </h2>
                <span className="rounded-full bg-emerald-50 border border-emerald-200/70 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                  将合并记入「{MEAL_TYPE_LABELS[mealType]}」
                </span>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="prep-bowl-title"
                  className="block text-xs font-medium text-slate-600"
                >
                  自定义餐食标题（留空将自动命名）
                </label>
                <input
                  id="prep-bowl-title"
                  type="text"
                  value={prepBowlTitle}
                  onChange={(e) => setPrepBowlTitle(e.target.value)}
                  placeholder={defaultPrepBowlTitle}
                  className="w-full rounded-xl border border-emerald-200 bg-emerald-50/30 px-3.5 py-2 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>

              <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200/70 bg-slate-50/50 px-3">
                {prepBowlItems.map((sub, idx) => (
                  <li
                    key={`${sub.name}-${sub.amountDesc}-${idx}`}
                    className="py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-slate-800">{sub.name}</span>
                        <span className="rounded-md bg-white border border-slate-200 px-1.5 py-0.5 text-[11px] font-medium text-slate-600 tabular-nums">
                          {sub.amountDesc}
                        </span>
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-slate-500 tabular-nums">
                        <span className="font-semibold text-slate-700">{sub.calories} kcal</span>
                        <span>
                          蛋{sub.proteinG}g · 碳{sub.carbsG}g · 脂{sub.fatG}g
                        </span>
                        <span className="text-indigo-600 font-medium">
                          钠 {sub.sodiumMg ?? 0}mg
                        </span>
                        {(sub.potassiumMg ?? 0) > 0 && (
                          <span className="text-teal-700 font-medium">
                            钾 {sub.potassiumMg}mg
                          </span>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleRemovePrepBowlItem(idx)}
                      aria-label={`从拼盘移除 ${sub.name}`}
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>

              {/* Live Totals Strip */}
              <div className="rounded-xl bg-emerald-50/80 border border-emerald-200/80 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  <span className="font-bold text-emerald-900 text-sm">
                    总热量 {prepBowlTotals.calories} kcal
                  </span>
                  <span className="text-slate-700">
                    蛋 {prepBowlTotals.proteinG}g · 碳 {prepBowlTotals.carbsG}g · 脂{' '}
                    {prepBowlTotals.fatG}g
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded-full bg-indigo-50 border border-indigo-200/80 px-2.5 py-0.5 font-semibold text-indigo-700">
                    总钠 {prepBowlTotals.sodiumMg} mg (≈ {sodiumToSaltGrams(prepBowlTotals.sodiumMg)}g 盐)
                  </span>
                  <span className="rounded-full bg-teal-50 border border-teal-200/80 px-2.5 py-0.5 font-semibold text-teal-700">
                    总钾 {prepBowlTotals.potassiumMg} mg
                  </span>
                  {prepBowlTotals.fiberG > 0 && (
                    <span className="rounded-full bg-lime-50 border border-lime-200/80 px-2.5 py-0.5 font-semibold text-lime-800">
                      纤维 {prepBowlTotals.fiberG} g
                    </span>
                  )}
                </div>
              </div>

              {timingTag === 'pre_workout' && prepBowlTotals.fiberG >= 8 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-2 text-[11px] font-medium text-amber-900">
                  💡 练前一餐膳食纤维偏高（{prepBowlTotals.fiberG}g ≥ 8g）可能延缓胃排空引起练中腹胀，练前 60~90 分钟建议优选白米/大米糊/香蕉等低纤快碳。
                </div>
              )}

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-0.5">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={prepBowlSaveFav}
                    onChange={(e) => setPrepBowlSaveFav(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 accent-emerald-600"
                  />
                  <Star className="h-3.5 w-3.5 text-amber-500" />
                  同时存为我的常吃配方
                </label>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleClearPrepBowl}
                    className="flex-1 sm:flex-none rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-600 transition cursor-pointer"
                  >
                    清空拼盘
                  </button>
                  <button
                    type="button"
                    disabled={savingPrepBowl}
                    onClick={() => void handleCommitPrepBowl()}
                    className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-sm shadow-emerald-600/20 transition cursor-pointer"
                  >
                    <Check className="h-4 w-4" />
                    {savingPrepBowl ? '保存中...' : '合并记入本餐'}
                  </button>
                </div>
              </div>
            </section>
          )}

          {/* Built-in Chinese Foods & Bodybuilding Condiments Library */}
          <section className="rounded-2xl bg-white border border-slate-200/70 shadow-sm p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-emerald-600" />
                <h2 className="text-sm font-semibold text-slate-900">
                  内置 {PRESET_FOODS.length} 种中式食物与备赛调料库
                </h2>
              </div>
              <span className="text-xs text-slate-500 tabular-nums">
                匹配 {filteredPresetFoods.length} 种
              </span>
            </div>

            {/* Weight-Basis Filter Switcher & High-K Toggle */}
            <div className="flex flex-wrap items-center gap-1.5">
              <div
                className="flex items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1"
                role="radiogroup"
                aria-label="计重方式筛选"
              >
                {BASIS_FILTER_OPTIONS.map((opt) => {
                  const active = basisFilter === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => {
                        setBasisFilter(opt.id);
                        setSelectedCategory('全部');
                        setShowAllLibrary(false);
                      }}
                      className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-semibold border transition cursor-pointer ${
                        active
                          ? opt.id === 'condiment'
                            ? 'bg-violet-600 text-white border-violet-600 shadow-sm'
                            : opt.id === 'cooked'
                              ? 'bg-amber-500 text-white border-amber-500 shadow-sm'
                              : 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
                <button
                  type="button"
                  aria-pressed={onlyHighPotassium}
                  onClick={() => {
                    setOnlyHighPotassium((prev) => !prev);
                    setShowAllLibrary(false);
                  }}
                  className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-semibold border transition cursor-pointer tabular-nums ${
                    onlyHighPotassium
                      ? 'bg-lime-600 text-white border-lime-600 shadow-sm'
                      : 'bg-lime-50 text-lime-700 border-lime-200/80 hover:bg-lime-100/80'
                  }`}
                >
                  🍌 只看高钾消水肿 ({highPotassiumTotalCount})
                </button>
              </div>
            </div>

            {/* Search Input */}
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="搜索食物、生重食材或调料，如 鸡胸肉 / 橄榄油 / 生抽 / 食盐"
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
                  试试切换筛选条件或换个关键词，也可使用「手动快记」/「AI 识菜」。
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  {globalQueryMatchesCount > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCategory('全部');
                        setBasisFilter('all');
                        setOnlyHighPotassium(false);
                      }}
                      className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 px-3.5 py-1.5 text-xs font-semibold text-emerald-700 transition cursor-pointer"
                    >
                      在其他分类中找到 {globalQueryMatchesCount} 种「{searchQuery.trim()}」（点击查看全部）
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setMode('manual')}
                    className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white transition cursor-pointer"
                  >
                    <PenLine className="h-3.5 w-3.5" />
                    去手动快记
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                {visiblePresetFoods.map((item) => {
                  const isExpanded = expandedFoodId === item.id;
                  const defaultScaled = scalePresetFoodByGrams(item, item.defaultServingGrams);
                  const liveScaled = isExpanded ? scalePresetFoodByGrams(item, pickerGrams) : null;
                  const basisBadge = WEIGHT_BASIS_BADGES[item.weightBasis];
                  const isCondiment = item.weightBasis === 'condiment';
                  const isRaw = item.weightBasis === 'raw';
                  const isHighK = isHighPotassiumFood(item);
                  const halfServingGrams = Math.max(10, Math.round(item.defaultServingGrams * 0.5));

                  const quickGramOptions: Array<{ label: string; grams: number }> = isCondiment
                    ? CONDIMENT_QUICK_GRAMS.map((g) => ({ label: `${g}g`, grams: g }))
                    : isRaw
                      ? [
                          ...RAW_QUICK_GRAMS.map((g) => ({ label: `${g}g`, grams: g })),
                          ...(RAW_QUICK_GRAMS.includes(
                            item.defaultServingGrams as (typeof RAW_QUICK_GRAMS)[number]
                          )
                            ? []
                            : [
                                {
                                  label: `默认(${item.defaultServingGrams}g)`,
                                  grams: item.defaultServingGrams
                                }
                              ])
                        ]
                      : [
                          { label: `0.5份 (${halfServingGrams}g)`, grams: halfServingGrams },
                          {
                            label: `1份 (${item.defaultServingGrams}g)`,
                            grams: item.defaultServingGrams
                          },
                          { label: '100g', grams: 100 },
                          { label: '200g', grams: 200 }
                        ];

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
                            <span
                              className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${basisBadge.className}`}
                            >
                              {basisBadge.label}
                            </span>
                            {isHighK && (
                              <span className="rounded-md border px-1.5 py-0.5 text-[10px] font-semibold bg-lime-50 text-lime-700 border-lime-200/80">
                                🍌 高钾消水肿
                              </span>
                            )}
                            <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                              {item.category}
                            </span>
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500 tabular-nums">
                            <span>
                              {item.defaultServingLabel} ({formatGramsLabel(item.defaultServingGrams)}) ·{' '}
                              {item.caloriesPer100g} kcal/100g
                            </span>
                            {(isCondiment || defaultScaled.sodiumMg >= 150) && (
                              <span className="text-indigo-600 font-medium">
                                钠 {defaultScaled.sodiumMg}mg/份
                              </span>
                            )}
                            {(isHighK || defaultScaled.potassiumMg >= 250) && (
                              <span className="text-teal-700 font-medium">
                                钾 {defaultScaled.potassiumMg}mg/份
                              </span>
                            )}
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

                      {/* Inline Precision Portion Picker */}
                      {isExpanded && liveScaled && (
                        <div className="border-t border-emerald-200/70 px-3.5 py-3.5 space-y-3 bg-white/85 rounded-b-xl">
                          {isRaw && (
                            <div className="rounded-lg bg-emerald-50/80 border border-emerald-200/70 px-2.5 py-1.5 text-[11px] font-medium text-emerald-800">
                              按烹饪前生重计算（0油0盐纯原食材），建议搭配「+ 加入备餐拼盘」累加炒菜用油与食盐。
                            </div>
                          )}

                          {/* Quick Preset Buttons */}
                          <div className="flex flex-wrap gap-1.5">
                            {quickGramOptions.map((opt) => (
                              <button
                                key={opt.label}
                                type="button"
                                onClick={() => setPickerGramsInput(String(opt.grams))}
                                className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold tabular-nums transition cursor-pointer ${
                                  pickerGrams === opt.grams
                                    ? isCondiment
                                      ? 'bg-violet-600 text-white'
                                      : 'bg-emerald-600 text-white'
                                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80'
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>

                          {/* Custom Grams & Live Macro + Sodium Preview */}
                          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                            <div className="relative w-full sm:w-36 shrink-0">
                              <input
                                type="number"
                                inputMode={isCondiment ? 'decimal' : 'numeric'}
                                min={isCondiment ? 0.1 : 1}
                                max={3000}
                                step={isCondiment ? 0.5 : 1}
                                value={pickerGramsInput}
                                onChange={(e) => setPickerGramsInput(e.target.value)}
                                aria-label="自定义克重"
                                className="w-full rounded-xl border border-slate-200 bg-white pl-3 pr-10 py-2 text-sm font-bold text-slate-900 tabular-nums focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                              />
                              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                                克 g
                              </span>
                            </div>

                            <div className="flex-1 space-y-1.5">
                              <div className="grid grid-cols-4 gap-1.5 rounded-xl bg-slate-50 border border-slate-200/70 p-2 text-center tabular-nums">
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

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                <div
                                  className={`flex items-center justify-between rounded-lg px-2.5 py-1 text-xs tabular-nums ${
                                    isCondiment
                                      ? 'bg-violet-50 border border-violet-200/70 text-violet-800 font-semibold'
                                      : 'bg-indigo-50/60 border border-indigo-100 text-indigo-700 font-medium'
                                  }`}
                                >
                                  <span>钠含量</span>
                                  <span>
                                    钠 {liveScaled.sodiumMg}mg
                                    {isCondiment || liveScaled.sodiumMg > 0
                                      ? ` (≈${sodiumToSaltGrams(liveScaled.sodiumMg)}g盐)`
                                      : ''}
                                  </span>
                                </div>
                                <div className="flex items-center justify-between rounded-lg px-2.5 py-1 text-xs tabular-nums bg-teal-50/70 border border-teal-100 text-teal-800 font-medium">
                                  <span>钾含量</span>
                                  <span>钾 {liveScaled.potassiumMg}mg</span>
                                </div>
                              </div>
                            </div>
                          </div>

                          {/* Star toggle & Dual CTAs (Prep Bowl + Direct Log) */}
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

                            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleAddToPrepBowl(item)}
                                className="inline-flex items-center justify-center gap-1 rounded-xl border border-emerald-500 bg-emerald-50/70 hover:bg-emerald-100 px-3.5 py-2 text-xs sm:text-sm font-semibold text-emerald-700 transition cursor-pointer"
                              >
                                <Plus className="h-4 w-4" />
                                加入备餐拼盘
                              </button>

                              <button
                                type="button"
                                onClick={() => void handleLogPresetFood(item)}
                                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-sm shadow-emerald-600/20 transition cursor-pointer"
                              >
                                <Check className="h-4 w-4" />
                                直接记入本餐 ({liveScaled.calories} kcal)
                              </button>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}

                {!showAllLibrary &&
                  !searchQuery.trim() &&
                  selectedCategory === '全部' &&
                  basisFilter === 'all' &&
                  !onlyHighPotassium &&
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

          {/* Optional Sodium, Salt Converter & Potassium */}
          <div className="rounded-xl border border-indigo-200/70 bg-indigo-50/40 p-3 space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="space-y-1">
                <label
                  htmlFor="manual-sodium"
                  className="block text-xs font-medium text-indigo-800"
                >
                  钠含量 (mg)（选填）
                </label>
                <input
                  id="manual-sodium"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={1}
                  value={manualSodiumMg}
                  onChange={(e) => {
                    setManualSodiumMg(e.target.value);
                    setManualSaltG('');
                  }}
                  placeholder="例如：393（参照营养成分表）"
                  className="w-full rounded-xl border border-indigo-200/80 bg-white px-3 py-2 text-sm font-semibold text-slate-900 tabular-nums focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="manual-salt"
                  className="block text-xs font-medium text-indigo-800"
                >
                  或按食盐克数 (g) 快速换算
                </label>
                <input
                  id="manual-salt"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step={0.1}
                  value={manualSaltG}
                  onChange={(e) => {
                    const raw = e.target.value;
                    setManualSaltG(raw);
                    if (raw.trim() === '') {
                      setManualSodiumMg('');
                    } else {
                      const saltG = Math.max(0, Number(raw) || 0);
                      setManualSodiumMg(String(Math.round(saltG * 393)));
                    }
                  }}
                  placeholder="例如：1 或 1.5（1g 盐 ≈ 393mg 钠）"
                  className="w-full rounded-xl border border-indigo-200/80 bg-white px-3 py-2 text-sm font-semibold text-slate-900 tabular-nums focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="manual-potassium"
                  className="block text-xs font-medium text-teal-800"
                >
                  钾含量 (mg)（选填）
                </label>
                <input
                  id="manual-potassium"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={1}
                  value={manualPotassiumMg}
                  onChange={(e) => setManualPotassiumMg(e.target.value)}
                  placeholder="例如：420（助消肿锁水）"
                  className="w-full rounded-xl border border-teal-200/80 bg-white px-3 py-2 text-sm font-semibold text-slate-900 tabular-nums focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                />
              </div>
            </div>
            {(Number(manualSodiumMg) || 0) > 0 && (
              <p className="text-[11px] font-medium text-indigo-700 tabular-nums">
                当前记录钠 {Math.max(0, Math.round(Number(manualSodiumMg) || 0))} mg（≈{' '}
                {sodiumToSaltGrams(Math.max(0, Number(manualSodiumMg) || 0))} g 食盐）
              </p>
            )}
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
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 tabular-nums">
            <span className="font-semibold text-emerald-700">{dailyTotals.calories} kcal</span>
            <span className="text-slate-300">|</span>
            <span>
              蛋{dailyTotals.proteinG}g · 碳{dailyTotals.carbsG}g · 脂{dailyTotals.fatG}g
            </span>
            <span className="text-slate-300">|</span>
            <span className="font-medium text-indigo-700">
              钠 {dailyTotals.sodiumMg} mg (≈ {sodiumToSaltGrams(dailyTotals.sodiumMg)}g 盐)
            </span>
            <span className="text-slate-300">|</span>
            <span className="font-medium text-teal-700">钾 {dailyTotals.potassiumMg} mg</span>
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
                          <span className="rounded-md bg-lime-50 px-1.5 py-0.5 font-medium text-lime-800">
                            纤 {meal.fiberG}g
                          </span>
                        )}
                        {(meal.sodiumMg ?? 0) > 0 && (
                          <span className="rounded-md bg-indigo-50 px-1.5 py-0.5 font-medium text-indigo-700">
                            钠 {meal.sodiumMg}mg
                          </span>
                        )}
                        {(meal.potassiumMg ?? 0) > 0 && (
                          <span className="rounded-md bg-teal-50 px-1.5 py-0.5 font-medium text-teal-700">
                            钾 {meal.potassiumMg}mg
                          </span>
                        )}
                      </div>
                      {meal.items.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {meal.items.map((sub, subIdx) => (
                            <span
                              key={`${sub.name}-${sub.amountDesc}-${subIdx}`}
                              className="inline-flex items-center gap-1 rounded-md bg-slate-100/90 border border-slate-200/70 px-1.5 py-0.5 text-[10px] text-slate-600 tabular-nums"
                            >
                              <span className="font-medium text-slate-700">{sub.name}</span>
                              <span>{sub.amountDesc}</span>
                              {(sub.sodiumMg ?? 0) > 0 && (
                                <span className="text-indigo-600">钠{sub.sodiumMg}mg</span>
                              )}
                              {(sub.potassiumMg ?? 0) > 0 && (
                                <span className="text-teal-700">钾{sub.potassiumMg}mg</span>
                              )}
                            </span>
                          ))}
                        </div>
                      )}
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
