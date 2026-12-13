import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Activity,
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Dumbbell,
  Flame,
  Search,
  Trash2,
  TrendingUp,
  Watch,
  X
} from 'lucide-react';
import type { AppTab } from '../../App';
import { workoutRepo } from '../../db/database';
import {
  calculateMetCalories,
  estimateWorkoutSweatLoss,
  sodiumToSaltGrams
} from '../../domain/energy';
import {
  CARDIO_FILTER_OPTIONS,
  PRESET_CARDIO_WORKOUTS,
  matchesCardioCategory,
  type CardioFilterCategory,
  type MuscleGroup,
  type PresetCardioWorkout
} from '../../domain/presetWorkouts';
import {
  buildExerciseProgressSeries,
  listTrainedExerciseNames
} from '../../domain/workoutAnalytics';
import type { StrengthExerciseLog, UserProfile, WorkoutLog } from '../../types/models';
import { formatDisplayDate } from '../../utils/date';
import { ExerciseProgressChart } from './ExerciseProgressChart';
import { StrengthEditor } from './StrengthEditor';
import { WeeklyMuscleVolumeCard } from './WeeklyMuscleVolumeCard';
import { Zone2HeartRateCard } from './Zone2HeartRateCard';

export interface WorkoutsPageProps {
  selectedDate: string;
  profile: UserProfile;
  onNavigate: (tab: AppTab, subAction?: string) => void;
}

type WorkoutTabMode = 'cardio' | 'strength';

function formatExerciseSummary(exercise: StrengthExerciseLog): string {
  if (exercise.sets.length === 0) return exercise.name;
  const workingSets = exercise.sets.filter((s) => s.setType !== 'warmup');
  const warmupCount = exercise.sets.length - workingSets.length;
  const targetSets = workingSets.length > 0 ? workingSets : exercise.sets;
  const count = targetSets.length;
  const maxWeight = Math.max(...targetSets.map((s) => s.weightKg));
  const avgReps = Math.round(
    targetSets.reduce((sum, s) => sum + s.reps, 0) / count
  );
  const warmupSuffix = warmupCount > 0 && workingSets.length > 0 ? ` (+${warmupCount}热身)` : '';
  if (maxWeight > 0) {
    return `${exercise.name} ${maxWeight}kg×${avgReps}×${count}组${warmupSuffix}`;
  }
  return `${exercise.name} 自重×${avgReps}×${count}组${warmupSuffix}`;
}

export function WorkoutsPage({ selectedDate, profile, onNavigate }: WorkoutsPageProps) {
  const [mode, setMode] = useState<WorkoutTabMode>('cardio');
  const [toast, setToast] = useState<string | null>(null);
  const [externalMuscleFilter, setExternalMuscleFilter] = useState<{
    group: MuscleGroup;
    nonce: number;
  } | null>(null);
  const [draftToLoad, setDraftToLoad] = useState<{
    workout: WorkoutLog;
    nonce: number;
  } | null>(null);
  const [showProgressExplorer, setShowProgressExplorer] = useState(false);
  const [selectedProgressExercise, setSelectedProgressExercise] = useState<string>('');

  // Cardio panel state
  const [cardioSearch, setCardioSearch] = useState('');
  const [cardioCategory, setCardioCategory] = useState<CardioFilterCategory>('all');
  const [selectedPresetId, setSelectedPresetId] = useState<string>(
    PRESET_CARDIO_WORKOUTS[0].id
  );
  const [cardioTitle, setCardioTitle] = useState<string>(PRESET_CARDIO_WORKOUTS[0].name);
  const [cardioMet, setCardioMet] = useState<number>(PRESET_CARDIO_WORKOUTS[0].met);
  const [cardioDuration, setCardioDuration] = useState<number>(
    PRESET_CARDIO_WORKOUTS[0].defaultMinutes
  );
  const [isManualCalories, setIsManualCalories] = useState(false);
  const [manualCalories, setManualCalories] = useState('300');
  const [cardioError, setCardioError] = useState<string | null>(null);
  const [savingCardio, setSavingCardio] = useState(false);

  const dailyWorkouts =
    useLiveQuery(() => workoutRepo.listByDate(selectedDate), [selectedDate]) ?? [];
  const allWorkouts = useLiveQuery(() => workoutRepo.listAllActive(), []) ?? [];

  const trainedExerciseNames = useMemo(
    () => listTrainedExerciseNames(allWorkouts),
    [allWorkouts]
  );

  const activeProgressExercise =
    selectedProgressExercise && trainedExerciseNames.includes(selectedProgressExercise)
      ? selectedProgressExercise
      : (trainedExerciseNames[0] ?? '');

  const activeProgressSeries = useMemo(
    () =>
      activeProgressExercise
        ? buildExerciseProgressSeries(allWorkouts, activeProgressExercise)
        : [],
    [allWorkouts, activeProgressExercise]
  );

  const totalBurnedToday = useMemo(
    () => Math.round(dailyWorkouts.reduce((sum, w) => sum + w.caloriesBurned, 0)),
    [dailyWorkouts]
  );

  const filteredCardioPresets = useMemo(() => {
    const normalized = cardioSearch.trim().toLowerCase();
    return PRESET_CARDIO_WORKOUTS.filter((item) => {
      if (!matchesCardioCategory(item, cardioCategory)) return false;
      if (!normalized) return true;
      return (
        item.name.toLowerCase().includes(normalized) ||
        item.tag.toLowerCase().includes(normalized)
      );
    });
  }, [cardioSearch, cardioCategory]);

  const estimatedCardioCalories = useMemo(
    () => calculateMetCalories(cardioMet, profile.weightKg, cardioDuration),
    [cardioMet, profile.weightKg, cardioDuration]
  );

  const finalCardioCalories = isManualCalories
    ? Math.max(0, Math.round(Number(manualCalories) || 0))
    : estimatedCardioCalories;

  const cardioSweatEstimate = useMemo(
    () =>
      estimateWorkoutSweatLoss({
        category: 'cardio',
        durationMinutes: Math.max(0, Math.round(cardioDuration) || 0),
        metValue: isManualCalories ? 0 : cardioMet
      }),
    [cardioDuration, cardioMet, isManualCalories]
  );

  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const showToast = (message: string) => {
    setToast(message);
  };

  const handleSelectCardioPreset = (preset: PresetCardioWorkout) => {
    setSelectedPresetId(preset.id);
    setCardioTitle(preset.name);
    setCardioMet(preset.met);
    setCardioDuration(preset.defaultMinutes);
    setCardioError(null);
  };

  const handleToggleWatchMode = (checked: boolean) => {
    setIsManualCalories(checked);
    setCardioError(null);
    if (checked) {
      if (!cardioTitle.trim()) {
        setCardioTitle('手表/手环活动消耗');
      }
      if (estimatedCardioCalories > 0) {
        setManualCalories(String(estimatedCardioCalories));
      }
    }
  };

  const handleReuseStrengthWorkout = (workout: WorkoutLog) => {
    setMode('strength');
    setDraftToLoad({ workout, nonce: Date.now() });
    showToast(`已将「${workout.title}」载入力量训练编辑器`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmitCardio = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (savingCardio) return;

    const title = cardioTitle.trim() || (isManualCalories ? '手表/手环运动消耗' : '有氧运动');
    const safeDuration = Math.max(1, Math.round(cardioDuration) || 30);
    const caloriesBurned = isManualCalories
      ? Math.max(0, Math.round(Number(manualCalories) || 0))
      : calculateMetCalories(cardioMet, profile.weightKg, safeDuration);

    if (caloriesBurned <= 0) {
      setCardioError('消耗热量需要大于 0 kcal，请检查时长或手表数值');
      return;
    }

    try {
      setSavingCardio(true);
      setCardioError(null);
      await workoutRepo.add({
        date: selectedDate,
        category: 'cardio',
        title,
        durationMinutes: safeDuration,
        metValue: isManualCalories ? 0 : cardioMet,
        caloriesBurned,
        isManualCalories,
        totalVolumeKg: 0,
        exercises: []
      });

      showToast(`已记入运动「${title}」(-${caloriesBurned} kcal)`);
    } finally {
      setSavingCardio(false);
    }
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Transient Green Toast */}
      {toast && (
        <div
          role="status"
          className="fixed top-4 md:top-6 left-1/2 -translate-x-1/2 z-50 max-w-[92vw] inline-flex items-center gap-2 rounded-full bg-emerald-600 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-lg shadow-emerald-600/30"
        >
          <Check className="h-4 w-4 shrink-0" />
          <span className="truncate">{toast}</span>
        </div>
      )}

      {/* Top Header + Mode Toggle */}
      <section className="rounded-2xl bg-white border border-slate-200/70 shadow-sm p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
              <Dumbbell className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-base font-bold text-slate-900">记录运动</h1>
              <div className="inline-flex items-center gap-1 text-xs text-slate-500 tabular-nums">
                <Calendar className="h-3.5 w-3.5 text-emerald-600" />
                <span>{formatDisplayDate(selectedDate)}</span>
                <span className="text-slate-300">·</span>
                <span>按体重 {profile.weightKg} kg 估算</span>
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-sky-50/80 border border-sky-200/70 px-3 py-1.5 text-right tabular-nums">
            <div className="text-[11px] text-sky-700 font-medium">当日已消耗</div>
            <div className="text-sm font-bold text-sky-800">-{totalBurnedToday} kcal</div>
          </div>
        </div>

        {/* Dual-Mode Toggle */}
        <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setMode('cardio')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs sm:text-sm font-semibold transition cursor-pointer ${
              mode === 'cardio'
                ? 'bg-white text-emerald-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Activity className="h-4 w-4 shrink-0" />
            <span>有氧 / 日常消耗</span>
          </button>

          <button
            type="button"
            onClick={() => setMode('strength')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs sm:text-sm font-semibold transition cursor-pointer ${
              mode === 'strength'
                ? 'bg-white text-violet-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Dumbbell className="h-4 w-4 shrink-0" />
            <span>力量训练日志</span>
          </button>
        </div>
      </section>

      {/* Upgrade 4: Weekly Muscle Group Effective Sets Tracker */}
      <WeeklyMuscleVolumeCard
        selectedDate={selectedDate}
        onSelectMuscleGroup={(group) => {
          setMode('strength');
          setExternalMuscleFilter({ group, nonce: Date.now() });
        }}
      />

      {/* Cardio / Daily Activity Panel */}
      {mode === 'cardio' && (
        <div className="space-y-4">
          {/* Upgrade 5: Age-Based Zone 2 Heart Rate Guide */}
          <Zone2HeartRateCard age={profile.age} />

          {/* Watch Quick Toggle + Selected Workout Form */}
          <form
            onSubmit={handleSubmitCardio}
            className="rounded-2xl bg-white border border-slate-200/70 shadow-sm p-4 sm:p-5 space-y-4"
          >
            {/* Fast Watch Direct Entry Toggle */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5">
              <label className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-800 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isManualCalories}
                  onChange={(e) => handleToggleWatchMode(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 accent-emerald-600"
                />
                <Watch className="h-4 w-4 text-sky-600 shrink-0" />
                直接填手表/手环消耗卡路里
              </label>
              <span className="text-[11px] text-slate-500">
                {isManualCalories ? '已开启实测直录模式' : '默认按运动 MET 与体重估算'}
              </span>
            </div>

            {/* Editable Title & Calorie Preview */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              <div className="sm:col-span-7 space-y-1">
                <label htmlFor="cardio-title" className="block text-xs font-medium text-slate-600">
                  运动项目名称
                </label>
                <input
                  id="cardio-title"
                  type="text"
                  value={cardioTitle}
                  onChange={(e) => setCardioTitle(e.target.value)}
                  placeholder="例如：跑步机爬坡快走 / Apple Watch 动态消耗"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm font-semibold text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>

              <div className="sm:col-span-5">
                {isManualCalories ? (
                  <div className="space-y-1">
                    <label
                      htmlFor="cardio-manual-kcal"
                      className="block text-xs font-medium text-sky-700"
                    >
                      手表实测消耗 (kcal)
                    </label>
                    <div className="relative">
                      <input
                        id="cardio-manual-kcal"
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={5000}
                        value={manualCalories}
                        onChange={(e) => setManualCalories(e.target.value)}
                        className="w-full rounded-xl border border-sky-300 bg-sky-50/50 pl-3.5 pr-12 py-2.5 text-base font-extrabold text-sky-900 tabular-nums focus:border-sky-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                      />
                      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-sky-600">
                        kcal
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl bg-emerald-50/70 border border-emerald-200/70 px-3.5 py-2 flex items-center justify-between gap-2 tabular-nums">
                    <div>
                      <div className="text-[11px] font-medium text-emerald-700">预估消耗</div>
                      <div className="text-[11px] text-emerald-600/80">MET {cardioMet}</div>
                    </div>
                    <div className="flex items-baseline gap-1">
                      <Flame className="h-4 w-4 text-emerald-600 self-center" />
                      <span className="text-2xl font-extrabold text-emerald-800">
                        {estimatedCardioCalories}
                      </span>
                      <span className="text-xs font-medium text-emerald-700">kcal</span>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Duration Slider (10 ~ 180 min) + Exact Input */}
            <div className="rounded-xl bg-slate-50/70 border border-slate-200/70 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="cardio-duration-input"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700"
                >
                  <Clock className="h-3.5 w-3.5 text-slate-500" />
                  运动时长
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    id="cardio-duration-input"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={360}
                    value={cardioDuration}
                    onChange={(e) => setCardioDuration(Math.max(1, Number(e.target.value) || 0))}
                    className="w-20 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-right text-sm font-bold text-slate-900 tabular-nums focus:border-emerald-500 focus:outline-none"
                  />
                  <span className="text-xs text-slate-500">分钟</span>
                </div>
              </div>

              <input
                type="range"
                min={10}
                max={180}
                step={5}
                value={Math.min(180, Math.max(10, cardioDuration))}
                onChange={(e) => setCardioDuration(Number(e.target.value))}
                aria-label="运动时长滑块"
                className="w-full accent-emerald-600 cursor-pointer"
              />
              <div className="flex justify-between text-[11px] text-slate-400 tabular-nums">
                <span>10分钟</span>
                <span>45分钟</span>
                <span>90分钟</span>
                <span>180分钟</span>
              </div>
            </div>

            {(cardioSweatEstimate.sweatSodiumMg > 0 || cardioSweatEstimate.sweatWaterMl > 0) && (
              <div className="rounded-xl border border-sky-200/80 bg-gradient-to-r from-sky-50/90 to-cyan-50/80 px-3.5 py-2.5 text-xs font-medium text-sky-900 leading-relaxed tabular-nums">
                💦 本次训练预计排汗需额外回补约 +{cardioSweatEstimate.sweatSodiumMg}mg 钠（≈
                {sodiumToSaltGrams(cardioSweatEstimate.sweatSodiumMg)}g盐）与 +
                {cardioSweatEstimate.sweatWaterMl}ml 水，保存后将自动叠加到今日看板动态目标
              </div>
            )}

            {cardioError && (
              <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                {cardioError}
              </p>
            )}

            <button
              type="submit"
              disabled={savingCardio}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 px-5 py-3 text-sm font-semibold text-white shadow-sm shadow-emerald-600/20 transition cursor-pointer"
            >
              <Check className="h-4 w-4" />
              {savingCardio
                ? '保存中...'
                : `记入今日运动消耗 (-${finalCardioCalories} kcal)`}
            </button>
          </form>

          {/* Searchable Grid of Preset Cardio Workouts */}
          <section className="rounded-2xl bg-white border border-slate-200/70 shadow-sm p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-emerald-600" />
                <h2 className="text-sm font-semibold text-slate-900">
                  备赛有氧与日常运动库
                </h2>
              </div>
              <span className="text-xs text-slate-400 tabular-nums">
                共 {filteredCardioPresets.length} 项
              </span>
            </div>

            {/* Cardio Category Filter Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1">
              {CARDIO_FILTER_OPTIONS.map((opt) => {
                const active = cardioCategory === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setCardioCategory(opt.id)}
                    className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition cursor-pointer ${
                      active
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80 hover:text-slate-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={cardioSearch}
                onChange={(e) => setCardioSearch(e.target.value)}
                placeholder="搜索运动项目或标签，如 爬坡 / 空腹 / Zone 2 / 羽毛球 / 游泳"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-9 pr-9 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
              {cardioSearch && (
                <button
                  type="button"
                  onClick={() => setCardioSearch('')}
                  aria-label="清空运动搜索"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 flex h-6 w-6 items-center justify-center rounded-full text-slate-400 hover:bg-slate-200/70 hover:text-slate-600 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {filteredCardioPresets.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 py-6 text-center text-xs text-slate-500">
                未找到匹配的运动项目，可以切换上方分类或直接修改名称/开启手表直录模式。
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {filteredCardioPresets.map((preset) => {
                  const selected = !isManualCalories && selectedPresetId === preset.id;
                  const isPrepTag = preset.tag === '备赛刷脂' || preset.tag === 'Zone 2';
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleSelectCardioPreset(preset)}
                      className={`rounded-xl border p-3 text-left transition cursor-pointer ${
                        selected
                          ? 'border-emerald-500 bg-emerald-50/70 ring-2 ring-emerald-500/15'
                          : 'border-slate-200/80 bg-white hover:border-slate-300 hover:bg-slate-50/70'
                      }`}
                    >
                      <div className="text-xs sm:text-sm font-semibold text-slate-900 line-clamp-2 leading-snug">
                        {preset.name}
                      </div>
                      <div className="mt-1.5 flex items-center justify-between gap-1 text-[11px]">
                        <span
                          className={`rounded-md px-1.5 py-0.5 font-medium ${
                            selected
                              ? 'bg-emerald-100 text-emerald-700'
                              : isPrepTag
                                ? 'bg-teal-50 text-teal-700'
                                : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          {preset.tag}
                        </span>
                        <span className="font-semibold text-slate-600 tabular-nums">
                          MET {preset.met}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Strength Training Panel */}
      {mode === 'strength' && (
        <div className="space-y-4">
          {/* Upgrade 6B: Collapsible Per-Exercise Strength Progression Browser */}
          {trainedExerciseNames.length > 0 && (
            <section className="rounded-2xl bg-white border border-slate-200/70 shadow-sm p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-violet-50 text-violet-600 shrink-0">
                    <TrendingUp className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-xs sm:text-sm font-bold text-slate-900">
                      单动作历史力量成长曲线
                    </h2>
                    <p className="text-[11px] text-slate-500 truncate">
                      已追踪 {trainedExerciseNames.length} 个动作的 1RM、最高重量与单次容量趋势
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowProgressExplorer((prev) => !prev)}
                  className="shrink-0 inline-flex items-center gap-1 rounded-xl border border-violet-200 bg-violet-50/70 hover:bg-violet-100 px-3 py-1.5 text-xs font-semibold text-violet-700 transition cursor-pointer"
                >
                  {showProgressExplorer ? (
                    <>
                      <span>收起曲线</span>
                      <ChevronUp className="h-3.5 w-3.5" />
                    </>
                  ) : (
                    <>
                      <span>展开查看</span>
                      <ChevronDown className="h-3.5 w-3.5" />
                    </>
                  )}
                </button>
              </div>

              {showProgressExplorer && (
                <div className="space-y-3 pt-1">
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1">
                    {trainedExerciseNames.map((name) => {
                      const active = activeProgressExercise === name;
                      return (
                        <button
                          key={name}
                          type="button"
                          onClick={() => setSelectedProgressExercise(name)}
                          className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition cursor-pointer ${
                            active
                              ? 'bg-violet-600 text-white shadow-sm'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80'
                          }`}
                        >
                          {name}
                        </button>
                      );
                    })}
                  </div>

                  {activeProgressExercise && (
                    <ExerciseProgressChart
                      exerciseName={activeProgressExercise}
                      points={activeProgressSeries}
                    />
                  )}
                </div>
              )}
            </section>
          )}

          <StrengthEditor
            selectedDate={selectedDate}
            weightKg={profile.weightKg}
            externalMuscleFilter={externalMuscleFilter}
            draftToLoad={draftToLoad}
            onSaved={showToast}
            onOpenSettings={() => onNavigate('coach', 'settings')}
          />
        </div>
      )}

      {/* Bottom Section: Daily Logged Workouts List */}
      <section className="rounded-2xl bg-white border border-slate-200/70 shadow-sm p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Dumbbell className="h-4 w-4 text-sky-600" />
            <h2 className="text-sm sm:text-base font-semibold text-slate-900">当日已记录运动</h2>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 tabular-nums">
              {dailyWorkouts.length} 项
            </span>
          </div>
          <span className="text-xs font-semibold text-sky-700 tabular-nums">
            总消耗 -{totalBurnedToday} kcal
          </span>
        </div>

        {dailyWorkouts.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-6 text-center text-xs text-slate-500">
            这一天还没有运动记录，记录后系统会自动累计总消耗、力量训练容量与本周肌群有效组数。
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {dailyWorkouts.map((workout) => (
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

                  <div className="min-w-0 space-y-1">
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
                      {workout.isManualCalories && (
                        <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">
                          手表实测
                        </span>
                      )}
                      <span className="text-sm font-semibold text-slate-900 truncate">
                        {workout.title}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500 tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 text-slate-400" />
                        {workout.durationMinutes} 分钟
                      </span>
                      {workout.category === 'strength' && workout.totalVolumeKg > 0 && (
                        <span className="font-semibold text-violet-700">
                          有效容量 {workout.totalVolumeKg} kg
                        </span>
                      )}
                      {workout.category === 'strength' && workout.exercises.length > 0 && (
                        <button
                          type="button"
                          onClick={() => handleReuseStrengthWorkout(workout)}
                          className="inline-flex items-center gap-1 font-semibold text-indigo-600 hover:text-indigo-800 cursor-pointer"
                        >
                          <Copy className="h-3 w-3" />
                          复用课表
                        </button>
                      )}
                    </div>

                    {workout.category === 'strength' && workout.exercises.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {workout.exercises.map((ex, idx) => (
                          <span
                            key={`${workout.id}-ex-${idx}`}
                            className="rounded-md bg-slate-100/90 px-2 py-0.5 text-[11px] text-slate-600 tabular-nums"
                          >
                            {formatExerciseSummary(ex)}
                          </span>
                        ))}
                      </div>
                    )}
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
      </section>
    </div>
  );
}
