import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  Clock,
  Dumbbell,
  Flame,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Watch,
  X
} from 'lucide-react';
import { parseWorkoutWithAi } from '../../ai/aiClient';
import { workoutRepo } from '../../db/database';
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
import { hasValidAiKey, useSettingsStore } from '../../settings/settingsStore';
import type { StrengthExerciseLog, StrengthSet } from '../../types/models';

export interface StrengthEditorProps {
  selectedDate: string;
  weightKg: number;
  onSaved: (toast: string) => void;
  onOpenSettings: () => void;
}

interface EditableExercise extends StrengthExerciseLog {
  localId: string;
}

function makeLocalId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function StrengthEditor({
  selectedDate,
  weightKg,
  onSaved,
  onOpenSettings
}: StrengthEditorProps) {
  const settings = useSettingsStore((state) => state.settings);
  const aiReady = hasValidAiKey(settings.ai);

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

  // Watch manual calories override
  const [isManualCalories, setIsManualCalories] = useState(false);
  const [manualCalories, setManualCalories] = useState('250');

  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const filteredPresetExercises = useMemo(() => {
    if (activeMuscleGroup === '全部') return PRESET_STRENGTH_EXERCISES;
    return PRESET_STRENGTH_EXERCISES.filter((ex) => ex.muscleGroup === activeMuscleGroup);
  }, [activeMuscleGroup]);

  const totalVolumeKg = useMemo(() => calculateStrengthVolumeKg(exercises), [exercises]);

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
              ? ex.sets.map((s) => ({ weightKg: s.weightKg, reps: s.reps }))
              : [{ weightKg: 20, reps: 10 }]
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
    setExercises((prev) => [
      ...prev,
      {
        localId: makeLocalId(),
        name: preset.name,
        muscleGroup: preset.muscleGroup,
        sets: [{ weightKg: preset.defaultWeightKg, reps: preset.defaultReps }]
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
    setExercises((prev) => [
      ...prev,
      {
        localId: makeLocalId(),
        name: trimmed,
        muscleGroup: group,
        sets: [{ weightKg: 20, reps: 10 }]
      }
    ]);
    setCustomExerciseName('');
  };

  const handleRemoveExercise = (localId: string) => {
    setAiMetValue(null);
    setExercises((prev) => prev.filter((ex) => ex.localId !== localId));
  };

  const handleAddSet = (localId: string) => {
    setExercises((prev) =>
      prev.map((ex) => {
        if (ex.localId !== localId) return ex;
        const lastSet = ex.sets[ex.sets.length - 1];
        const nextSet: StrengthSet = lastSet
          ? { weightKg: lastSet.weightKg, reps: lastSet.reps }
          : { weightKg: 20, reps: 10 };
        return { ...ex, sets: [...ex.sets, nextSet] };
      })
    );
  };

  const handleUpdateSet = (
    localId: string,
    setIndex: number,
    field: keyof StrengthSet,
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

  const handleSaveWorkout = async () => {
    if (saving) return;

    if (exercises.length === 0) {
      setFormError('请至少添加一个力量训练动作（可从动作库点选或自定义输入）');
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
            reps: Math.max(1, Math.round(s.reps))
          }))
      }))
      .filter((ex) => ex.name && ex.sets.length > 0);

    if (cleanExercises.length === 0) {
      setFormError('每个动作至少需要 1 组有效次数（次数大于 0）');
      return;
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
      onSaved(`已保存力量训练「${finalTitle}」(容量 ${volume} kg · -${caloriesBurned} kcal)`);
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
            配置 AI Key 可一句话自动拆解力量训练日志，当前支持直接点选动作库手动记录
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

      {/* Title, Duration & Movement Picker */}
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

        {/* Muscle Group Filter Pills */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-700">快速点选动作库</span>
            <span className="text-[11px] text-slate-400">点击动作即可加入下方训练表</span>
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
            {filteredPresetExercises.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleAddPresetExercise(preset)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200/80 bg-slate-50 hover:border-violet-300 hover:bg-violet-50 hover:text-violet-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition cursor-pointer"
              >
                <Plus className="h-3 w-3 text-violet-500" />
                <span>{preset.name}</span>
              </button>
            ))}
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
            点选上方动作库芯片，或使用自定义动作 / AI 一句话解析开始记录组数与重量。
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {exercises.map((exercise, exIndex) => {
            const exerciseVol = calculateStrengthVolumeKg([exercise]);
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
                      {exerciseVol} kg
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

                {/* Sets Table */}
                <div className="space-y-2">
                  {exercise.sets.map((set, setIdx) => (
                    <div
                      key={`${exercise.localId}-set-${setIdx}`}
                      className="grid grid-cols-12 items-center gap-2 rounded-xl bg-slate-50/80 px-2.5 py-2"
                    >
                      <div className="col-span-3 sm:col-span-2 text-xs font-semibold text-slate-600 tabular-nums">
                        第 {setIdx + 1} 组
                      </div>

                      <div className="col-span-4 sm:col-span-4 relative">
                        <input
                          type="number"
                          inputMode="decimal"
                          min={0}
                          step={0.5}
                          value={set.weightKg}
                          onChange={(e) =>
                            handleUpdateSet(
                              exercise.localId,
                              setIdx,
                              'weightKg',
                              Number(e.target.value) || 0
                            )
                          }
                          aria-label={`${exercise.name} 第${setIdx + 1}组重量`}
                          className="w-full rounded-lg border border-slate-200 bg-white pl-2.5 pr-8 py-1.5 text-sm font-bold text-slate-900 tabular-nums focus:border-violet-500 focus:outline-none"
                        />
                        <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[11px] text-slate-400">
                          kg
                        </span>
                      </div>

                      <div className="col-span-4 sm:col-span-4 relative">
                        <input
                          type="number"
                          inputMode="numeric"
                          min={1}
                          step={1}
                          value={set.reps}
                          onChange={(e) =>
                            handleUpdateSet(
                              exercise.localId,
                              setIdx,
                              'reps',
                              Number(e.target.value) || 0
                            )
                          }
                          aria-label={`${exercise.name} 第${setIdx + 1}组次数`}
                          className="w-full rounded-lg border border-slate-200 bg-white pl-2.5 pr-7 py-1.5 text-sm font-bold text-slate-900 tabular-nums focus:border-violet-500 focus:outline-none"
                        />
                        <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[11px] text-slate-400">
                          次
                        </span>
                      </div>

                      <div className="col-span-1 sm:col-span-2 flex justify-end">
                        <button
                          type="button"
                          onClick={() => handleRemoveSet(exercise.localId, setIdx)}
                          aria-label={`删除第${setIdx + 1}组`}
                          className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => handleAddSet(exercise.localId)}
                  className="w-full inline-flex items-center justify-center gap-1 rounded-xl border border-dashed border-violet-300 bg-violet-50/50 hover:bg-violet-50 py-2 text-xs font-semibold text-violet-700 transition cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  添加一组（自动沿用上一组重量和次数）
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Live Summary Footer */}
      <div className="rounded-2xl bg-white border border-slate-200/70 shadow-sm p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-xl bg-violet-50/70 border border-violet-200/60 p-3 tabular-nums">
            <div className="text-[11px] font-medium text-violet-700">总训练容量</div>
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
    </div>
  );
}
