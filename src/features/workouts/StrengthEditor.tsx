import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertCircle,
  BookmarkPlus,
  Check,
  Clock,
  Dumbbell,
  Flame,
  Loader2,
  Plus,
  Shield,
  Sparkles,
  Timer,
  Trash2,
  TrendingUp,
  Watch,
  X
} from 'lucide-react';
import { parseWorkoutWithAi } from '../../ai/aiClient';
import { workoutRepo, workoutTemplateRepo } from '../../db/database';
import {
  calculateMetCalories,
  calculateStrengthVolumeKg,
  estimateWorkoutSweatLoss,
  inferStrengthMet,
  sodiumToSaltGrams
} from '../../domain/energy';
import {
  MUSCLE_GROUPS,
  PRESET_STRENGTH_EXERCISES,
  type MuscleGroup,
  type PresetStrengthExercise
} from '../../domain/presetWorkouts';
import { applyActiveDeloadToExercises } from '../../domain/recoveryCoach';
import {
  buildExerciseHistoryMap,
  buildExerciseProgressSeries,
  evaluateSetPr,
  normalizeExerciseKey,
  recommendDefaultRestSeconds
} from '../../domain/workoutAnalytics';
import { hasValidAiKey, useSettingsStore } from '../../settings/settingsStore';
import type { StrengthExerciseLog, StrengthSet, WorkoutLog } from '../../types/models';
import { formatShortDate } from '../../utils/date';
import { ExerciseProgressChart } from './ExerciseProgressChart';
import { AiProgramGeneratorCard } from './AiProgramGeneratorCard';
import { RestTimerFloatingBar, type ActiveRestTimer } from './RestTimerFloatingBar';
import {
  WorkoutTemplateBar,
  type LoadableWorkoutTemplate
} from './WorkoutTemplateBar';

export interface StrengthEditorProps {
  selectedDate: string;
  weightKg: number;
  externalMuscleFilter?: { group: MuscleGroup; nonce: number } | null;
  draftToLoad?: { workout: WorkoutLog; nonce: number } | null;
  onSaved: (toast: string) => void;
  onOpenSettings: () => void;
}

interface EditableExercise extends StrengthExerciseLog {
  localId: string;
}

type RestPreference = 'auto' | 60 | 90 | 120 | 180;

function makeLocalId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function roundToHalfKg(val: number): number {
  return Math.max(0, Math.round(val * 2) / 2);
}

export function StrengthEditor({
  selectedDate,
  weightKg,
  externalMuscleFilter,
  draftToLoad,
  onSaved,
  onOpenSettings
}: StrengthEditorProps) {
  const settings = useSettingsStore((state) => state.settings);
  const aiReady = hasValidAiKey(settings.ai);

  // All active workout logs for progressive overload history & PR comparison
  const allWorkouts = useLiveQuery(() => workoutRepo.listAllActive(), []) ?? [];
  const exerciseHistoryMap = useMemo(
    () => buildExerciseHistoryMap(allWorkouts),
    [allWorkouts]
  );

  // AI 1-sentence parser state
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiParsing, setAiParsing] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiMetValue, setAiMetValue] = useState<number | null>(null);

  // Workout editor state
  const [title, setTitle] = useState('');
  const [durationMinutes, setDurationMinutes] = useState(45);
  const [activeMuscleGroup, setActiveMuscleGroup] = useState<MuscleGroup | '全部'>('全部');
  const [customExerciseName, setCustomExerciseName] = useState('');
  const [exercises, setExercises] = useState<EditableExercise[]>([]);

  // Rest timer state
  const [restPreference, setRestPreference] = useState<RestPreference>('auto');
  const [restTimer, setRestTimer] = useState<ActiveRestTimer | null>(null);
  const [deloadMode, setDeloadMode] = useState(false);
  const [expandedChartIds, setExpandedChartIds] = useState<Record<string, boolean>>({});

  // Save custom template inline state
  const [showSaveTemplateBox, setShowSaveTemplateBox] = useState(false);
  const [templateNameInput, setTemplateNameInput] = useState('');
  const [savingTemplate, setSavingTemplate] = useState(false);

  // Watch manual calories override
  const [isManualCalories, setIsManualCalories] = useState(false);
  const [manualCalories, setManualCalories] = useState('250');

  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (externalMuscleFilter) {
      setActiveMuscleGroup(externalMuscleFilter.group);
    }
  }, [externalMuscleFilter]);

  useEffect(() => {
    if (!draftToLoad) return;
    const { workout } = draftToLoad;
    setAiMetValue(null);
    setFormError(null);
    setTitle(workout.title);
    setDurationMinutes(workout.durationMinutes || 45);
    setExercises(
      workout.exercises.map((ex) => ({
        localId: makeLocalId(),
        name: ex.name,
        muscleGroup: ex.muscleGroup,
        sets:
          ex.sets.length > 0
            ? ex.sets.map((s) => ({
                weightKg: s.weightKg,
                reps: s.reps,
                setType: s.setType ?? 'working',
                rir: s.rir,
                completed: false
              }))
            : [{ weightKg: 20, reps: 10, setType: 'working', completed: false }]
      }))
    );
  }, [draftToLoad]);

  const filteredPresetExercises = useMemo(() => {
    if (activeMuscleGroup === '全部') return PRESET_STRENGTH_EXERCISES;
    return PRESET_STRENGTH_EXERCISES.filter((ex) => ex.muscleGroup === activeMuscleGroup);
  }, [activeMuscleGroup]);

  const totalVolumeKg = useMemo(() => calculateStrengthVolumeKg(exercises), [exercises]);

  const effectiveWorkingSetCount = useMemo(
    () =>
      exercises.reduce(
        (sum, ex) =>
          sum + ex.sets.filter((s) => s.setType !== 'warmup' && s.reps > 0).length,
        0
      ),
    [exercises]
  );

  const effectiveMet = useMemo(() => {
    if (aiMetValue !== null) return aiMetValue;
    return inferStrengthMet(exercises);
  }, [aiMetValue, exercises]);

  const estimatedMetCalories = useMemo(
    () => calculateMetCalories(effectiveMet, weightKg, durationMinutes),
    [effectiveMet, weightKg, durationMinutes]
  );

  const finalCaloriesBurned = isManualCalories
    ? Math.max(0, Math.round(Number(manualCalories) || 0))
    : estimatedMetCalories;

  const strengthSweatEstimate = useMemo(
    () =>
      estimateWorkoutSweatLoss({
        category: 'strength',
        durationMinutes: Math.max(0, Math.round(durationMinutes) || 0),
        metValue: effectiveMet
      }),
    [durationMinutes, effectiveMet]
  );

  const buildInitialSetsForExercise = (
    name: string,
    fallbackWeightKg: number,
    fallbackReps: number,
    fallbackSetCount = 1
  ): StrengthSet[] => {
    const history = exerciseHistoryMap.get(normalizeExerciseKey(name));
    if (history && history.lastWorkingSets.length > 0) {
      const cloned: StrengthSet[] = history.lastWorkingSets.map((s) => ({
        weightKg: s.weightKg,
        reps: s.reps,
        setType: 'working',
        rir: s.rir,
        completed: false
      }));
      // If loading a multi-set template whose count exceeds last session, pad using last working set
      while (cloned.length < fallbackSetCount) {
        const tail = cloned[cloned.length - 1];
        cloned.push({
          weightKg: tail.weightKg,
          reps: tail.reps,
          setType: 'working',
          rir: tail.rir,
          completed: false
        });
      }
      return cloned;
    }

    return Array.from({ length: Math.max(1, fallbackSetCount) }, () => ({
      weightKg: fallbackWeightKg,
      reps: fallbackReps,
      setType: 'working' as const,
      completed: false
    }));
  };

  const startRestTimer = (seconds: number, label: string) => {
    const safeSec = Math.max(15, Math.round(seconds));
    setRestTimer({
      endTimeMs: Date.now() + safeSec * 1000,
      totalSeconds: safeSec,
      label
    });
  };

  const handleAdjustRestSeconds = (deltaSeconds: number) => {
    setRestTimer((prev) => {
      if (!prev) return prev;
      const currentLeft = Math.max(0, Math.ceil((prev.endTimeMs - Date.now()) / 1000));
      const nextLeft = Math.max(5, currentLeft + deltaSeconds);
      return {
        ...prev,
        endTimeMs: Date.now() + nextLeft * 1000,
        totalSeconds: Math.max(prev.totalSeconds, nextLeft)
      };
    });
  };

  const handleSelectTimerPreset = (seconds: number) => {
    setRestPreference(seconds as 60 | 90 | 120 | 180);
    setRestTimer((prev) => ({
      endTimeMs: Date.now() + seconds * 1000,
      totalSeconds: seconds,
      label: prev?.label ?? '组间休息倒计时'
    }));
  };

  const handleLoadTemplate = (template: LoadableWorkoutTemplate) => {
    setAiMetValue(null);
    setFormError(null);
    setTitle(template.name);
    setDurationMinutes(template.defaultDurationMinutes || 50);

    let prefilledCount = 0;
    let nextExercises: EditableExercise[] = template.exercises.map((tplEx) => {
      const hasHistory = exerciseHistoryMap.has(normalizeExerciseKey(tplEx.name));
      if (hasHistory) prefilledCount += 1;
      return {
        localId: makeLocalId(),
        name: tplEx.name,
        muscleGroup: tplEx.muscleGroup,
        sets: buildInitialSetsForExercise(
          tplEx.name,
          tplEx.defaultWeightKg,
          tplEx.defaultReps,
          tplEx.defaultSets
        )
      };
    });

    if (deloadMode) {
      nextExercises = applyActiveDeloadToExercises(nextExercises);
      setTitle(template.name.startsWith('[减载]') ? template.name : `[减载] ${template.name}`);
    }

    setExercises(nextExercises);
    onSaved(
      deloadMode
        ? `已按「科学减载模式」载入「${template.name}」（保留100%重量、正式组数减半、RIR 3）`
        : prefilledCount > 0
          ? `已载入课表「${template.name}」（自动带入 ${prefilledCount} 个动作的历史重量）`
          : `已载入课表「${template.name}」(${nextExercises.length} 个动作)`
    );
  };

  const handleToggleDeloadMode = () => {
    const nextEnabled = !deloadMode;
    setDeloadMode(nextEnabled);
    if (nextEnabled && exercises.length > 0) {
      setExercises((prev) => applyActiveDeloadToExercises(prev));
      setTitle((prev) => (prev && !prev.startsWith('[减载]') ? `[减载] ${prev}` : prev));
      onSaved('已切换为「科学减载模式」：当前动作已保留原重量、正式组数减半且目标 RIR 3');
    }
  };

  const handleAiParse = async () => {
    if (aiParsing) return;
    if (!aiPrompt.trim()) {
      setAiError('请先输入一段力量训练描述');
      return;
    }

    try {
      setAiParsing(true);
      setAiError(null);
      setFormError(null);
      const parsed = await parseWorkoutWithAi(settings.ai, aiPrompt);
      setTitle(parsed.title);
      setDurationMinutes(parsed.durationMinutes);
      setAiMetValue(parsed.metValue);
      setExercises(
        parsed.exercises.map((ex) => ({
          localId: makeLocalId(),
          name: ex.name,
          muscleGroup: ex.muscleGroup,
          sets:
            ex.sets.length > 0
              ? ex.sets.map((s) => ({
                  weightKg: s.weightKg,
                  reps: s.reps,
                  setType: 'working' as const,
                  completed: false
                }))
              : [{ weightKg: 20, reps: 10, setType: 'working' as const, completed: false }]
        }))
      );
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'AI 解析训练记录失败，请稍后重试');
    } finally {
      setAiParsing(false);
    }
  };

  const handleAddPresetExercise = (preset: PresetStrengthExercise) => {
    setAiMetValue(null);
    setFormError(null);
    const initialSets = buildInitialSetsForExercise(
      preset.name,
      preset.defaultWeightKg,
      preset.defaultReps,
      1
    );
    setExercises((prev) => [
      ...prev,
      {
        localId: makeLocalId(),
        name: preset.name,
        muscleGroup: preset.muscleGroup,
        sets: initialSets
      }
    ]);
    if (!title.trim()) {
      setTitle(`${preset.muscleGroup}力量训练`);
    }
  };

  const handleAddCustomExercise = () => {
    const trimmed = customExerciseName.trim();
    if (!trimmed) return;
    setAiMetValue(null);
    setFormError(null);
    const group = activeMuscleGroup === '全部' ? undefined : activeMuscleGroup;
    const initialSets = buildInitialSetsForExercise(trimmed, 20, 10, 1);
    setExercises((prev) => [
      ...prev,
      {
        localId: makeLocalId(),
        name: trimmed,
        muscleGroup: group,
        sets: initialSets
      }
    ]);
    setCustomExerciseName('');
  };

  const handleRemoveExercise = (localId: string) => {
    setAiMetValue(null);
    setExercises((prev) => prev.filter((ex) => ex.localId !== localId));
  };

  const handleProgressiveOverloadBump = (localId: string, deltaKg = 2.5) => {
    setExercises((prev) =>
      prev.map((ex) => {
        if (ex.localId !== localId) return ex;
        return {
          ...ex,
          sets: ex.sets.map((s) =>
            s.setType === 'warmup'
              ? s
              : { ...s, weightKg: roundToHalfKg(s.weightKg + deltaKg) }
          )
        };
      })
    );
  };

  const handleAddSet = (localId: string) => {
    setExercises((prev) =>
      prev.map((ex) => {
        if (ex.localId !== localId) return ex;
        const workingSets = ex.sets.filter((s) => s.setType !== 'warmup');
        const lastRef = workingSets[workingSets.length - 1] ?? ex.sets[ex.sets.length - 1];
        const nextSet: StrengthSet = lastRef
          ? {
              weightKg: lastRef.weightKg,
              reps: lastRef.reps,
              setType: 'working',
              rir: lastRef.rir,
              completed: false
            }
          : { weightKg: 20, reps: 10, setType: 'working', completed: false };
        return { ...ex, sets: [...ex.sets, nextSet] };
      })
    );
  };

  const handleAddWarmupSet = (localId: string) => {
    setExercises((prev) =>
      prev.map((ex) => {
        if (ex.localId !== localId) return ex;
        const firstWorking = ex.sets.find((s) => s.setType !== 'warmup');
        const warmupWeight =
          firstWorking && firstWorking.weightKg > 0
            ? Math.max(0, Math.round((firstWorking.weightKg * 0.5) / 2.5) * 2.5)
            : 0;
        const warmupSet: StrengthSet = {
          weightKg: warmupWeight,
          reps: 10,
          setType: 'warmup',
          completed: false
        };
        // Insert warmup right after existing warmup sets (at the top of the exercise)
        const firstWorkingIndex = ex.sets.findIndex((s) => s.setType !== 'warmup');
        if (firstWorkingIndex === -1) {
          return { ...ex, sets: [...ex.sets, warmupSet] };
        }
        const nextSets = [...ex.sets];
        nextSets.splice(firstWorkingIndex, 0, warmupSet);
        return { ...ex, sets: nextSets };
      })
    );
  };

  const handleUpdateSetNumber = (
    localId: string,
    setIndex: number,
    field: 'weightKg' | 'reps',
    value: number
  ) => {
    setExercises((prev) =>
      prev.map((ex) => {
        if (ex.localId !== localId) return ex;
        const nextSets = ex.sets.map((s, idx) =>
          idx === setIndex ? { ...s, [field]: Math.max(0, value) } : s
        );
        return { ...ex, sets: nextSets };
      })
    );
  };

  const handleToggleSetType = (localId: string, setIndex: number) => {
    setExercises((prev) =>
      prev.map((ex) => {
        if (ex.localId !== localId) return ex;
        const nextSets = ex.sets.map((s, idx) => {
          if (idx !== setIndex) return s;
          const nextType = s.setType === 'warmup' ? 'working' : 'warmup';
          return {
            ...s,
            setType: nextType as 'working' | 'warmup',
            rir: nextType === 'warmup' ? undefined : s.rir
          };
        });
        return { ...ex, sets: nextSets };
      })
    );
  };

  const handleUpdateSetRir = (localId: string, setIndex: number, rirValue: string) => {
    const parsed = rirValue === '' ? undefined : Number(rirValue);
    setExercises((prev) =>
      prev.map((ex) => {
        if (ex.localId !== localId) return ex;
        const nextSets = ex.sets.map((s, idx) =>
          idx === setIndex
            ? { ...s, rir: parsed !== undefined && Number.isFinite(parsed) ? parsed : undefined }
            : s
        );
        return { ...ex, sets: nextSets };
      })
    );
  };

  const handleToggleSetCompleted = (
    localId: string,
    setIndex: number,
    wasCompleted: boolean,
    exerciseName: string,
    workingNumberLabel: string
  ) => {
    const nextCompleted = !wasCompleted;

    setExercises((prev) =>
      prev.map((ex) => {
        if (ex.localId !== localId) return ex;
        const nextSets = ex.sets.map((s, idx) =>
          idx === setIndex ? { ...s, completed: nextCompleted } : s
        );
        return { ...ex, sets: nextSets };
      })
    );

    if (nextCompleted) {
      const restSec =
        restPreference === 'auto'
          ? recommendDefaultRestSeconds(exerciseName)
          : restPreference;
      startRestTimer(restSec, `${exerciseName} · ${workingNumberLabel}完成`);
    }
  };

  const handleRemoveSet = (localId: string, setIndex: number) => {
    setExercises((prev) =>
      prev
        .map((ex) => {
          if (ex.localId !== localId) return ex;
          return { ...ex, sets: ex.sets.filter((_, idx) => idx !== setIndex) };
        })
        .filter((ex) => ex.sets.length > 0)
    );
  };

  const handleOpenSaveTemplate = () => {
    const defaultName =
      title.trim() ||
      (exercises[0]?.muscleGroup ? `我的${exercises[0].muscleGroup}课表` : '我的自定义课表');
    setTemplateNameInput(defaultName);
    setShowSaveTemplateBox((prev) => !prev);
  };

  const handleSaveAsCustomTemplate = async () => {
    if (savingTemplate || exercises.length === 0) return;
    const trimmedName = templateNameInput.trim();
    if (!trimmedName) return;

    try {
      setSavingTemplate(true);
      await workoutTemplateRepo.add({
        name: trimmedName,
        splitTag: '我的自定义',
        defaultDurationMinutes: Math.max(15, Math.round(durationMinutes) || 45),
        exercises: exercises.map((ex) => {
          const workingSets = ex.sets.filter((s) => s.setType !== 'warmup' && s.reps > 0);
          const refSets = workingSets.length > 0 ? workingSets : ex.sets;
          const refSet = refSets[0] ?? { weightKg: 20, reps: 10 };
          return {
            name: ex.name.trim(),
            muscleGroup: ex.muscleGroup,
            defaultSets: Math.max(1, refSets.length),
            defaultWeightKg: Math.max(0, refSet.weightKg),
            defaultReps: Math.max(1, refSet.reps),
            restSeconds: recommendDefaultRestSeconds(ex.name)
          };
        })
      });
      setShowSaveTemplateBox(false);
      setTemplateNameInput('');
      onSaved(`已保存自定义课表模板「${trimmedName}」，可在上方「⭐ 我的模板」一键调用`);
    } finally {
      setSavingTemplate(false);
    }
  };

  const handleSaveWorkout = async () => {
    if (saving) return;

    if (exercises.length === 0) {
      setFormError('请至少添加一个力量训练动作（可一键载入分化课表或从动作库点选）');
      return;
    }

    const safeDuration = Math.max(1, Math.round(durationMinutes) || 45);
    const cleanExercises: StrengthExerciseLog[] = exercises
      .map((ex) => ({
        name: ex.name.trim(),
        muscleGroup: ex.muscleGroup,
        sets: ex.sets
          .filter((s) => s.reps > 0)
          .map((s) => ({
            weightKg: Math.max(0, Math.round(s.weightKg * 10) / 10),
            reps: Math.max(1, Math.round(s.reps)),
            setType: s.setType === 'warmup' ? ('warmup' as const) : ('working' as const),
            ...(s.rir !== undefined ? { rir: s.rir } : {}),
            ...(s.completed !== undefined ? { completed: s.completed } : {})
          }))
      }))
      .filter((ex) => ex.name && ex.sets.length > 0);

    if (cleanExercises.length === 0) {
      setFormError('每个动作至少需要 1 组有效次数（次数大于 0）');
      return;
    }

    // Count PR breakthroughs across exercises before persisting
    let prExerciseCount = 0;
    for (const ex of cleanExercises) {
      const history = exerciseHistoryMap.get(normalizeExerciseKey(ex.name));
      if (ex.sets.some((s) => evaluateSetPr(s, history).isPr)) {
        prExerciseCount += 1;
      }
    }

    const firstGroup = cleanExercises[0]?.muscleGroup;
    const finalTitle = title.trim() || (firstGroup ? `${firstGroup}力量训练` : '力量训练');
    const volume = calculateStrengthVolumeKg(cleanExercises);
    const met = aiMetValue ?? inferStrengthMet(cleanExercises);
    const caloriesBurned = isManualCalories
      ? Math.max(0, Math.round(Number(manualCalories) || 0))
      : calculateMetCalories(met, weightKg, safeDuration);

    try {
      setSaving(true);
      setFormError(null);
      await workoutRepo.add({
        date: selectedDate,
        category: 'strength',
        title: finalTitle,
        durationMinutes: safeDuration,
        metValue: met,
        caloriesBurned,
        isManualCalories,
        totalVolumeKg: volume,
        exercises: cleanExercises
      });

      setAiPrompt('');
      setAiMetValue(null);
      setTitle('');
      setDurationMinutes(45);
      setExercises([]);
      setIsManualCalories(false);
      setShowSaveTemplateBox(false);
      setRestTimer(null);

      const prSnippet = prExerciseCount > 0 ? ` · 🏆 刷新 ${prExerciseCount} 项 PR` : '';
      onSaved(
        `已保存力量训练「${finalTitle}」(有效容量 ${volume} kg${prSnippet} · -${caloriesBurned} kcal)`
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* AI 1-Sentence Strength Parser Bar */}
      {aiReady ? (
        <div className="rounded-2xl bg-gradient-to-br from-violet-50/80 via-white to-emerald-50/40 border border-violet-200/70 shadow-sm p-4 space-y-3">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-violet-100 text-violet-700 shrink-0">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-xs sm:text-sm font-semibold text-slate-900">
                AI 一句话自动拆解撸铁动作表
              </h3>
              <p className="text-[11px] text-slate-500">
                输入自然语言训练笔记，自动填充下方动作、重量、组数与预估 MET
              </p>
            </div>
          </div>

          <textarea
            rows={2}
            value={aiPrompt}
            onChange={(e) => setAiPrompt(e.target.value)}
            placeholder="一句话记撸铁：今天练胸50分钟，平板杠铃卧推60kg 4组10次，上斜哑铃20kg 3组8次"
            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/20 resize-none"
          />

          {aiError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{aiError}</span>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="button"
              disabled={aiParsing || !aiPrompt.trim()}
              onClick={() => void handleAiParse()}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-xl bg-violet-600 hover:bg-violet-700 disabled:bg-slate-200 disabled:text-slate-400 px-4 py-2 text-xs sm:text-sm font-semibold text-white transition cursor-pointer disabled:cursor-not-allowed"
            >
              {aiParsing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  正在拆解动作表...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  AI 自动拆解动作表
                </>
              )}
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-slate-400 shrink-0" />
            配置 AI Key 可一句话自动拆解力量训练日志，当前支持离线课表模板与动作库完整记录
          </span>
          <button
            type="button"
            onClick={onOpenSettings}
            className="font-semibold text-emerald-700 hover:text-emerald-800 underline underline-offset-2 cursor-pointer shrink-0"
          >
            去设置
          </button>
        </div>
      )}

      {/* AI Batch 2 Upgrade 5: AI Weak-Point & Periodized Split Template Generator */}
      <AiProgramGeneratorCard
        selectedDate={selectedDate}
        onLoadTemplate={handleLoadTemplate}
        onSaved={onSaved}
        onOpenSettings={onOpenSettings}
      />

      {/* Upgrade 2: Built-in Split Templates + Saved Custom Templates */}
      <WorkoutTemplateBar onLoadTemplate={handleLoadTemplate} />

      {/* Title, Duration, Rest Timer Default & Movement Picker */}
      <div className="rounded-2xl bg-white border border-slate-200/70 shadow-sm p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2 space-y-1">
            <label htmlFor="strength-title" className="block text-xs font-medium text-slate-600">
              训练主题
            </label>
            <input
              id="strength-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="例如：胸部力量训练 / 推日上肢"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="strength-duration" className="block text-xs font-medium text-slate-600">
              训练时长（分钟）
            </label>
            <div className="relative">
              <Clock className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                id="strength-duration"
                type="number"
                inputMode="numeric"
                min={1}
                max={360}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Math.max(1, Number(e.target.value) || 0))}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-9 pr-12 py-2 text-sm font-bold text-slate-900 tabular-nums focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                分钟
              </span>
            </div>
          </div>
        </div>

        {/* Default Rest Timer Preference Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 mr-1">
              <Timer className="h-3.5 w-3.5 text-violet-600" />
              组间休息默认：
            </span>
            {(['auto', 60, 90, 120, 180] as const).map((opt) => {
              const active = restPreference === opt;
              return (
                <button
                  key={String(opt)}
                  type="button"
                  onClick={() => setRestPreference(opt)}
                  className={`rounded-lg px-2 py-0.5 text-[11px] font-semibold tabular-nums transition cursor-pointer ${
                    active
                      ? 'bg-violet-600 text-white shadow-sm'
                      : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {opt === 'auto' ? '智能按动作' : `${opt}s`}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              aria-pressed={deloadMode}
              onClick={handleToggleDeloadMode}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                deloadMode
                  ? 'bg-sky-600 border-sky-600 text-white shadow-sm'
                  : 'bg-white border-sky-200 text-sky-700 hover:bg-sky-50'
              }`}
            >
              <Shield className="h-3 w-3" />
              {deloadMode ? '减载模式已开启' : '科学减载模式'}
            </button>

            <button
              type="button"
              onClick={() =>
                startRestTimer(restPreference === 'auto' ? 90 : restPreference, '手动组间休息')
              }
              className="inline-flex items-center gap-1 rounded-lg bg-slate-900 hover:bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-white transition cursor-pointer"
            >
              <Timer className="h-3 w-3" />
              立即计时
            </button>
          </div>
        </div>

        {deloadMode && (
          <div className="rounded-xl border border-sky-200/80 bg-sky-50/80 px-3 py-2 text-[11px] font-medium text-sky-900 leading-relaxed">
            🛡️ <strong>科学主动减载模式（PeerJ 2024 循证）</strong>：保留 100% 历史训练重量维持神经募集与绝对力量，正式组数自动减半（-45%）、目标 RIR 3，快速清除关节与中枢疲劳。
          </div>
        )}

        {/* Muscle Group Filter Pills */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-700">快速点选动作库</span>
            <span className="text-[11px] text-slate-400">
              点击自动带入「上次历史重量/次数」
            </span>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1">
            {(['全部', ...MUSCLE_GROUPS] as const).map((group) => {
              const active = activeMuscleGroup === group;
              return (
                <button
                  key={group}
                  type="button"
                  onClick={() => setActiveMuscleGroup(group)}
                  className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition cursor-pointer ${
                    active
                      ? 'bg-violet-600 text-white shadow-sm'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                  }`}
                >
                  {group}
                </button>
              );
            })}
          </div>

          {/* Quick-add Exercise Chips */}
          <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto pr-0.5">
            {filteredPresetExercises.map((preset) => {
              const hasHistory = exerciseHistoryMap.has(normalizeExerciseKey(preset.name));
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleAddPresetExercise(preset)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200/80 bg-slate-50 hover:border-violet-300 hover:bg-violet-50 hover:text-violet-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition cursor-pointer"
                >
                  <Plus className="h-3 w-3 text-violet-500" />
                  <span>{preset.name}</span>
                  {hasHistory && (
                    <span className="ml-0.5 h-1.5 w-1.5 rounded-full bg-emerald-500" title="有历史训练记录" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Custom Exercise Input */}
          <div className="flex items-center gap-2 pt-1">
            <input
              type="text"
              value={customExerciseName}
              onChange={(e) => setCustomExerciseName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddCustomExercise();
                }
              }}
              placeholder="输入自定义动作名称，如：史密斯斜板推胸"
              className="flex-1 min-w-0 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-violet-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-violet-500/20"
            />
            <button
              type="button"
              onClick={handleAddCustomExercise}
              disabled={!customExerciseName.trim()}
              className="shrink-0 inline-flex items-center gap-1 rounded-xl border border-violet-200 bg-violet-50 hover:bg-violet-100 disabled:opacity-50 px-3 py-2 text-xs font-semibold text-violet-700 transition cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              添加自定义动作
            </button>
          </div>
        </div>
      </div>

      {/* Structured Exercise Cards */}
      {exercises.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white/60 px-4 py-8 text-center space-y-1.5">
          <Dumbbell className="h-6 w-6 text-slate-300 mx-auto" />
          <p className="text-sm font-medium text-slate-600">还没有添加训练动作</p>
          <p className="text-xs text-slate-400">
            可在上方「一键分化课表」直接载入 PPL/上下肢/五分化模板，或点选动作库开始记录。
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {exercises.map((exercise, exIndex) => {
            const exerciseVol = calculateStrengthVolumeKg([exercise]);
            const history = exerciseHistoryMap.get(normalizeExerciseKey(exercise.name));
            const hasWeightedWorking = exercise.sets.some(
              (s) => s.setType !== 'warmup' && s.weightKg > 0
            );
            let workingCounter = 0;

            return (
              <div
                key={exercise.localId}
                className="rounded-2xl bg-white border border-slate-200/70 shadow-sm p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-violet-100 text-xs font-bold text-violet-700 shrink-0 tabular-nums">
                      {exIndex + 1}
                    </span>
                    <span className="text-sm font-bold text-slate-900 truncate">
                      {exercise.name}
                    </span>
                    {exercise.muscleGroup && (
                      <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-500 shrink-0">
                        {exercise.muscleGroup}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-xs font-semibold text-violet-700 tabular-nums">
                      有效 {exerciseVol} kg
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveExercise(exercise.localId)}
                      aria-label={`移除动作 ${exercise.name}`}
                      className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Upgrade 1: Previous Performance Banner + 1-Tap Progressive Overload */}
                {(history || hasWeightedWorking) && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200/70 bg-emerald-50/50 px-3 py-2 text-[11px]">
                    {history ? (
                      <div className="inline-flex flex-wrap items-center gap-1.5 text-emerald-900 font-medium tabular-nums">
                        <TrendingUp className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                        <span>
                          上次 ({formatShortDate(history.lastDate)}): {history.lastSummaryText}
                        </span>
                        <span className="text-emerald-700/80">
                          · 历史最高{' '}
                          {history.bestWeightKg > 0
                            ? `${history.bestWeightKg}kg (1RM ${history.bestEstimated1RmKg}kg)`
                            : `自重×${history.bestRepsAtBodyweight}次`}
                        </span>
                      </div>
                    ) : (
                      <span className="text-slate-500">
                        首次记录此动作，保存后将建立个人历史基准与 PR 追踪
                      </span>
                    )}

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {history && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedChartIds((prev) => ({
                              ...prev,
                              [exercise.localId]: !prev[exercise.localId]
                            }))
                          }
                          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition cursor-pointer ${
                            expandedChartIds[exercise.localId]
                              ? 'bg-violet-600 border-violet-600 text-white'
                              : 'bg-white border-violet-200 text-violet-700 hover:bg-violet-50'
                          }`}
                        >
                          <TrendingUp className="h-3 w-3" />
                          {expandedChartIds[exercise.localId] ? '收起曲线' : '力量曲线'}
                        </button>
                      )}

                      {hasWeightedWorking && (
                        <button
                          type="button"
                          onClick={() => handleProgressiveOverloadBump(exercise.localId, 2.5)}
                          className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white transition cursor-pointer tabular-nums"
                        >
                          +2.5kg 超负荷
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {history && expandedChartIds[exercise.localId] && (
                  <ExerciseProgressChart
                    exerciseName={exercise.name}
                    points={buildExerciseProgressSeries(allWorkouts, exercise.name)}
                  />
                )}

                {/* Sets Table */}
                <div className="space-y-2">
                  {exercise.sets.map((set, setIdx) => {
                    const isWarmup = set.setType === 'warmup';
                    if (!isWarmup) {
                      workingCounter += 1;
                    }
                    const currentWorkingNum = workingCounter;
                    const setLabel = isWarmup ? 'W 热身' : `第 ${currentWorkingNum} 组`;
                    const prEval = evaluateSetPr(set, history);

                    return (
                      <div
                        key={`${exercise.localId}-set-${setIdx}`}
                        className={`rounded-xl border px-2.5 py-2 space-y-1.5 transition ${
                          set.completed
                            ? 'bg-emerald-50/60 border-emerald-200/90'
                            : isWarmup
                              ? 'bg-amber-50/40 border-amber-200/70'
                              : 'bg-slate-50/80 border-slate-200/60'
                        }`}
                      >
                        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                          {/* Set Type Toggle (W Warmup vs Working Set Number) */}
                          <button
                            type="button"
                            onClick={() => handleToggleSetType(exercise.localId, setIdx)}
                            title="点击切换「W 热身组」或「正式组」（热身组不计入有效容量和每周有效组数）"
                            className={`shrink-0 min-w-[58px] rounded-lg border px-2 py-1.5 text-[11px] font-bold tabular-nums transition cursor-pointer ${
                              isWarmup
                                ? 'bg-amber-100 text-amber-800 border-amber-300'
                                : 'bg-white text-violet-700 border-violet-200 hover:bg-violet-50'
                            }`}
                          >
                            {setLabel}
                          </button>

                          {/* Weight Input */}
                          <div className="relative flex-1 min-w-[78px]">
                            <input
                              type="number"
                              inputMode="decimal"
                              min={0}
                              step={0.5}
                              value={set.weightKg}
                              onChange={(e) =>
                                handleUpdateSetNumber(
                                  exercise.localId,
                                  setIdx,
                                  'weightKg',
                                  Number(e.target.value) || 0
                                )
                              }
                              aria-label={`${exercise.name} ${setLabel}重量`}
                              className="w-full rounded-lg border border-slate-200 bg-white pl-2 pr-7 py-1.5 text-sm font-bold text-slate-900 tabular-nums focus:border-violet-500 focus:outline-none"
                            />
                            <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[11px] text-slate-400">
                              kg
                            </span>
                          </div>

                          {/* Reps Input */}
                          <div className="relative flex-1 min-w-[68px]">
                            <input
                              type="number"
                              inputMode="numeric"
                              min={1}
                              step={1}
                              value={set.reps}
                              onChange={(e) =>
                                handleUpdateSetNumber(
                                  exercise.localId,
                                  setIdx,
                                  'reps',
                                  Number(e.target.value) || 0
                                )
                              }
                              aria-label={`${exercise.name} ${setLabel}次数`}
                              className="w-full rounded-lg border border-slate-200 bg-white pl-2 pr-6 py-1.5 text-sm font-bold text-slate-900 tabular-nums focus:border-violet-500 focus:outline-none"
                            />
                            <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[11px] text-slate-400">
                              次
                            </span>
                          </div>

                          {/* Compact RIR Selector (Working sets only) */}
                          {!isWarmup && (
                            <select
                              aria-label={`${exercise.name} ${setLabel} RIR 保留次数`}
                              value={set.rir === undefined ? '' : String(set.rir)}
                              onChange={(e) =>
                                handleUpdateSetRir(exercise.localId, setIdx, e.target.value)
                              }
                              className="shrink-0 rounded-lg border border-slate-200 bg-white px-1.5 py-1.5 text-[11px] font-semibold text-slate-700 focus:border-violet-500 focus:outline-none cursor-pointer"
                            >
                              <option value="">RIR —</option>
                              <option value="0">RIR 0 力竭</option>
                              <option value="1">RIR 1</option>
                              <option value="2">RIR 2</option>
                              <option value="3">RIR 3</option>
                              <option value="4">RIR 4+</option>
                            </select>
                          )}

                          {/* Set Completion Checkbox -> Auto Triggers Rest Timer */}
                          <button
                            type="button"
                            onClick={() =>
                              handleToggleSetCompleted(
                                exercise.localId,
                                setIdx,
                                Boolean(set.completed),
                                exercise.name,
                                setLabel
                              )
                            }
                            aria-pressed={Boolean(set.completed)}
                            aria-label={`标记 ${exercise.name} ${setLabel}完成并开始组间休息`}
                            title="打勾完成本组，自动弹出组间休息倒计时"
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition cursor-pointer ${
                              set.completed
                                ? 'bg-emerald-600 border-emerald-600 text-white shadow-sm'
                                : 'bg-white border-slate-300 text-slate-400 hover:border-emerald-400 hover:text-emerald-600'
                            }`}
                          >
                            <Check className="h-4 w-4" />
                          </button>

                          {/* Remove Set */}
                          <button
                            type="button"
                            onClick={() => handleRemoveSet(exercise.localId, setIdx)}
                            aria-label={`删除 ${setLabel}`}
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        {/* Live 1RM Estimate & PR Badge Sub-row */}
                        {!isWarmup && (prEval.estimated1RmKg > 0 || prEval.isPr) && (
                          <div className="flex flex-wrap items-center justify-between gap-1.5 pl-1 text-[11px] tabular-nums">
                            {prEval.estimated1RmKg > 0 ? (
                              <span className="text-slate-500">
                                预估 1RM{' '}
                                <span className="font-semibold text-slate-700">
                                  {prEval.estimated1RmKg} kg
                                </span>
                              </span>
                            ) : (
                              <span />
                            )}

                            {prEval.isPr && prEval.badgeLabel && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 border border-amber-300 px-2 py-0.5 text-[11px] font-bold text-amber-900 shadow-xs">
                                {prEval.badgeLabel}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Add Warmup / Working Set Buttons */}
                <div className="grid grid-cols-12 gap-2">
                  <button
                    type="button"
                    onClick={() => handleAddWarmupSet(exercise.localId)}
                    className="col-span-4 sm:col-span-4 inline-flex items-center justify-center gap-1 rounded-xl border border-dashed border-amber-300 bg-amber-50/60 hover:bg-amber-50 py-2 text-xs font-semibold text-amber-800 transition cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    热身组 (W)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddSet(exercise.localId)}
                    className="col-span-8 sm:col-span-8 inline-flex items-center justify-center gap-1 rounded-xl border border-dashed border-violet-300 bg-violet-50/50 hover:bg-violet-50 py-2 text-xs font-semibold text-violet-700 transition cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    添加正式组（沿用上一组重量）
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Live Summary Footer */}
      <div className="rounded-2xl bg-white border border-slate-200/70 shadow-sm p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-xl bg-violet-50/70 border border-violet-200/60 p-3 tabular-nums">
            <div className="flex items-center justify-between gap-1 text-[11px] font-medium text-violet-700">
              <span>有效训练容量</span>
              <span className="rounded bg-white/80 px-1.5 py-0.5 text-[10px]">
                {effectiveWorkingSetCount} 正式组
              </span>
            </div>
            <div className="mt-1 flex items-baseline gap-1">
              <span className="text-xl sm:text-2xl font-extrabold text-violet-900">
                {totalVolumeKg}
              </span>
              <span className="text-xs font-medium text-violet-700">kg</span>
            </div>
          </div>

          <div className="rounded-xl bg-emerald-50/70 border border-emerald-200/60 p-3 tabular-nums">
            <div className="flex items-center justify-between gap-1 text-[11px] font-medium text-emerald-700">
              <span>{isManualCalories ? '手表实测消耗' : '预估消耗热量'}</span>
              {!isManualCalories && (
                <span className="rounded bg-white/80 px-1.5 py-0.5 text-[10px]">
                  MET {effectiveMet.toFixed(1)}
                </span>
              )}
            </div>
            <div className="mt-1 flex items-baseline gap-1">
              <Flame className="h-4 w-4 text-emerald-600 self-center" />
              <span className="text-xl sm:text-2xl font-extrabold text-emerald-900">
                {finalCaloriesBurned}
              </span>
              <span className="text-xs font-medium text-emerald-700">kcal</span>
            </div>
          </div>
        </div>

        {/* Save Current Exercises as Custom Template */}
        {exercises.length > 0 && (
          <div className="rounded-xl border border-indigo-200/70 bg-indigo-50/40 p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-indigo-900">
                常练这套分化动作？可存为个人模板下次一键调用
              </span>
              <button
                type="button"
                onClick={handleOpenSaveTemplate}
                className="inline-flex items-center gap-1 rounded-lg border border-indigo-300 bg-white hover:bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 transition cursor-pointer"
              >
                <BookmarkPlus className="h-3.5 w-3.5" />
                {showSaveTemplateBox ? '收起' : '⭐ 存为我的课表模板'}
              </button>
            </div>

            {showSaveTemplateBox && (
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <input
                  type="text"
                  value={templateNameInput}
                  onChange={(e) => setTemplateNameInput(e.target.value)}
                  placeholder="给模板起个名字，如：我的周一推胸+三头"
                  className="flex-1 min-w-0 rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs sm:text-sm font-medium text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
                <button
                  type="button"
                  disabled={savingTemplate || !templateNameInput.trim()}
                  onClick={() => void handleSaveAsCustomTemplate()}
                  className="shrink-0 inline-flex items-center justify-center gap-1 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 px-4 py-2 text-xs font-semibold text-white transition cursor-pointer"
                >
                  <Check className="h-3.5 w-3.5" />
                  {savingTemplate ? '保存中...' : '确认保存模板'}
                </button>
              </div>
            )}
          </div>
        )}

        {/* Watch Manual Override Toggle */}
        <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 space-y-2.5">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={isManualCalories}
              onChange={(e) => {
                const checked = e.target.checked;
                setIsManualCalories(checked);
                if (checked && estimatedMetCalories > 0) {
                  setManualCalories(String(estimatedMetCalories));
                }
              }}
              className="h-4 w-4 rounded border-slate-300 accent-emerald-600"
            />
            <Watch className="h-3.5 w-3.5 text-slate-500" />
            使用运动手表实测卡路里覆盖
          </label>

          {isManualCalories && (
            <div className="flex items-center gap-2">
              <div className="relative flex-1 sm:max-w-[200px]">
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={5000}
                  value={manualCalories}
                  onChange={(e) => setManualCalories(e.target.value)}
                  aria-label="运动手表实测卡路里"
                  className="w-full rounded-xl border border-slate-200 bg-white pl-3.5 pr-12 py-2 text-sm font-bold text-slate-900 tabular-nums focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                  kcal
                </span>
              </div>
              <span className="text-xs text-slate-500">将优先使用该数值入账</span>
            </div>
          )}
        </div>

        {(strengthSweatEstimate.sweatSodiumMg > 0 || strengthSweatEstimate.sweatWaterMl > 0) && (
          <div className="rounded-xl border border-sky-200/80 bg-gradient-to-r from-sky-50/90 to-cyan-50/80 px-3.5 py-2.5 text-xs font-medium text-sky-900 leading-relaxed tabular-nums">
            💦 本次训练预计排汗需额外回补约 +{strengthSweatEstimate.sweatSodiumMg}mg 钠（≈
            {sodiumToSaltGrams(strengthSweatEstimate.sweatSodiumMg)}g盐）与 +
            {strengthSweatEstimate.sweatWaterMl}ml 水，保存后将自动叠加到今日看板动态目标
          </div>
        )}

        {formError && (
          <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
            {formError}
          </p>
        )}

        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSaveWorkout()}
          className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 px-5 py-3 text-sm font-semibold text-white shadow-sm shadow-emerald-600/20 transition cursor-pointer"
        >
          <Check className="h-4 w-4" />
          {saving ? '保存中...' : '保存力量训练日志'}
        </button>
      </div>

      {/* Upgrade 3: Wall-clock Floating Rest Timer Bar */}
      <RestTimerFloatingBar
        timer={restTimer}
        onSelectPreset={handleSelectTimerPreset}
        onAdjustSeconds={handleAdjustRestSeconds}
        onDismiss={() => setRestTimer(null)}
      />
    </div>
  );
}
