import type { StrengthSet, WorkoutLog } from '../types/models';
import { formatShortDate } from '../utils/date';
import {
  MUSCLE_GROUPS,
  PRESET_STRENGTH_EXERCISES,
  type MuscleGroup
} from './presetWorkouts';

export interface ExerciseProgressPoint {
  date: string;
  label: string;
  bestWeightKg: number;
  bestEstimated1RmKg: number;
  sessionVolumeKg: number;
  workingSetsCount: number;
  topSetText: string;
}

export interface ExerciseHistorySnapshot {
  exerciseName: string;
  lastDate: string;
  lastWorkingSets: StrengthSet[];
  lastSummaryText: string;
  bestWeightKg: number;
  bestEstimated1RmKg: number;
  bestRepsAtBodyweight: number;
  sessionsCount: number;
}

export interface SetPrEvaluation {
  isPr: boolean;
  badgeLabel: string | null;
  estimated1RmKg: number;
}

export type WeeklyVolumeStatus = 'untrained' | 'building' | 'optimal' | 'overreaching';

export interface WeeklyMuscleGroupSummary {
  muscleGroup: MuscleGroup;
  effectiveSets: number;
  minOptimalSets: number;
  maxOptimalSets: number;
  status: WeeklyVolumeStatus;
  statusLabel: string;
}

export interface HeartRateZoneGuide {
  age: number;
  hrMax: number;
  zone2MinBpm: number;
  zone2MaxBpm: number;
  muscleSparingCapBpm: number;
}

const PRESET_MUSCLE_BY_NAME = new Map<string, MuscleGroup>(
  PRESET_STRENGTH_EXERCISES.map((ex) => [ex.name.trim().toLowerCase(), ex.muscleGroup])
);

export function normalizeExerciseKey(name: string): string {
  return name.trim().toLowerCase();
}

export function estimateOneRepMaxKg(weightKg: number, reps: number): number {
  if (!Number.isFinite(weightKg) || !Number.isFinite(reps) || weightKg <= 0 || reps <= 0) {
    return 0;
  }
  const safeReps = Math.round(reps);
  if (safeReps <= 1) {
    return Math.round(weightKg * 10) / 10;
  }
  const cappedReps = Math.min(30, safeReps);
  return Math.round(weightKg * (1 + cappedReps / 30) * 10) / 10;
}

function formatWorkingSetsSummary(sets: StrengthSet[]): string {
  if (sets.length === 0) return '';
  const allBodyweight = sets.every((s) => s.weightKg <= 0);
  if (allBodyweight) {
    const firstReps = sets[0].reps;
    const uniformReps = sets.every((s) => s.reps === firstReps);
    if (uniformReps) {
      return `自重×${firstReps}×${sets.length}组`;
    }
    const preview = sets
      .slice(0, 3)
      .map((s) => `自重×${s.reps}`)
      .join(', ');
    return sets.length > 3 ? `${preview}…` : preview;
  }

  const first = sets[0];
  const uniform = sets.every((s) => s.weightKg === first.weightKg && s.reps === first.reps);
  if (uniform && sets.length > 1) {
    return `${first.weightKg}kg×${first.reps}×${sets.length}组`;
  }

  const preview = sets
    .slice(0, 3)
    .map((s) => (s.weightKg > 0 ? `${s.weightKg}kg×${s.reps}` : `自重×${s.reps}`))
    .join(', ');
  return sets.length > 3 ? `${preview}…` : preview;
}

export function buildExerciseHistoryMap(
  workouts: WorkoutLog[]
): Map<string, ExerciseHistorySnapshot> {
  const activeStrength = workouts
    .filter((w) => w.deletedAt === null && w.category === 'strength')
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date) || a.updatedAt - b.updatedAt);

  const historyMap = new Map<string, ExerciseHistorySnapshot>();

  for (const workout of activeStrength) {
    for (const exercise of workout.exercises) {
      const key = normalizeExerciseKey(exercise.name);
      if (!key) continue;

      const workingSets = exercise.sets
        .filter((s) => s.setType !== 'warmup' && s.reps > 0)
        .map((s) => ({
          weightKg: Math.max(0, s.weightKg),
          reps: Math.max(1, Math.round(s.reps)),
          setType: 'working' as const,
          rir: s.rir
        }));

      if (workingSets.length === 0) continue;

      const existing = historyMap.get(key);
      let bestWeightKg = existing?.bestWeightKg ?? 0;
      let bestEstimated1RmKg = existing?.bestEstimated1RmKg ?? 0;
      let bestRepsAtBodyweight = existing?.bestRepsAtBodyweight ?? 0;

      for (const set of workingSets) {
        if (set.weightKg > 0) {
          if (set.weightKg > bestWeightKg) {
            bestWeightKg = set.weightKg;
          }
          const e1rm = estimateOneRepMaxKg(set.weightKg, set.reps);
          if (e1rm > bestEstimated1RmKg) {
            bestEstimated1RmKg = e1rm;
          }
        } else if (set.reps > bestRepsAtBodyweight) {
          bestRepsAtBodyweight = set.reps;
        }
      }

      historyMap.set(key, {
        exerciseName: exercise.name.trim(),
        lastDate: workout.date,
        lastWorkingSets: workingSets,
        lastSummaryText: formatWorkingSetsSummary(workingSets),
        bestWeightKg,
        bestEstimated1RmKg,
        bestRepsAtBodyweight,
        sessionsCount: (existing?.sessionsCount ?? 0) + 1
      });
    }
  }

  return historyMap;
}

export function evaluateSetPr(
  set: StrengthSet,
  history: ExerciseHistorySnapshot | undefined
): SetPrEvaluation {
  const estimated1RmKg =
    set.setType === 'warmup' ? 0 : estimateOneRepMaxKg(set.weightKg, set.reps);

  if (
    set.setType === 'warmup' ||
    !Number.isFinite(set.reps) ||
    set.reps <= 0 ||
    !history ||
    history.sessionsCount === 0
  ) {
    return {
      isPr: false,
      badgeLabel: null,
      estimated1RmKg
    };
  }

  if (set.weightKg > 0) {
    const beatsWeight = set.weightKg > history.bestWeightKg;
    const beats1Rm = estimated1RmKg > history.bestEstimated1RmKg;

    if (beatsWeight && beats1Rm) {
      return {
        isPr: true,
        badgeLabel: '🏆 重量 & 1RM 新纪录 PR!',
        estimated1RmKg
      };
    }
    if (beatsWeight) {
      return {
        isPr: true,
        badgeLabel: '🏆 最大重量 PR!',
        estimated1RmKg
      };
    }
    if (beats1Rm) {
      return {
        isPr: true,
        badgeLabel: '🏆 预估 1RM PR!',
        estimated1RmKg
      };
    }
    return {
      isPr: false,
      badgeLabel: null,
      estimated1RmKg
    };
  }

  if (history.bestWeightKg === 0 && set.reps > history.bestRepsAtBodyweight) {
    return {
      isPr: true,
      badgeLabel: '🏆 单组次数 PR!',
      estimated1RmKg: 0
    };
  }

  return {
    isPr: false,
    badgeLabel: null,
    estimated1RmKg: 0
  };
}

export function inferExerciseMuscleGroup(
  name: string,
  rawMuscleGroup?: string
): MuscleGroup | null {
  const raw = (rawMuscleGroup ?? '').trim();
  if (raw) {
    if (MUSCLE_GROUPS.includes(raw as MuscleGroup)) {
      return raw as MuscleGroup;
    }
    if (/胸/.test(raw)) return '胸部';
    if (/背/.test(raw)) return '背部';
    if (/腿|臀|下肢/.test(raw)) return '腿臀';
    if (/肩/.test(raw)) return '肩部';
    if (/臂|二头|三头/.test(raw)) return '手臂';
    if (/核心|腹|腰/.test(raw)) return '核心';
  }

  const key = normalizeExerciseKey(name);
  const presetMatch = PRESET_MUSCLE_BY_NAME.get(key);
  if (presetMatch) return presetMatch;

  // Check leg/glute keywords before generic deadlift so Romanian Deadlift maps to 腿臀
  if (/罗马尼亚|深蹲|腿|臀|提踵|分腿蹲/.test(name)) return '腿臀';
  if (/引体|下拉|划船|硬拉/.test(name)) return '背部';
  if (/卧推|夹胸|推胸|俯卧撑|双杠/.test(name)) return '胸部';
  if (/推举|侧平举|面拉|飞鸟|后束|前束/.test(name)) return '肩部';
  if (/弯举|三头|二头|臂屈伸|下压/.test(name)) return '手臂';
  if (/卷腹|举腿|健腹轮|转体|平板支撑|核心/.test(name)) return '核心';

  return null;
}

export function summarizeWeeklyMuscleSets(
  workouts: WorkoutLog[]
): WeeklyMuscleGroupSummary[] {
  const counts = new Map<MuscleGroup, number>(MUSCLE_GROUPS.map((g) => [g, 0]));

  for (const workout of workouts) {
    if (workout.deletedAt !== null || workout.category !== 'strength') continue;
    for (const exercise of workout.exercises) {
      const group = inferExerciseMuscleGroup(exercise.name, exercise.muscleGroup);
      if (!group) continue;
      const workingCount = exercise.sets.filter(
        (s) => s.setType !== 'warmup' && s.reps > 0
      ).length;
      if (workingCount > 0) {
        counts.set(group, (counts.get(group) ?? 0) + workingCount);
      }
    }
  }

  const MIN_OPTIMAL = 10;
  const MAX_OPTIMAL = 20;

  return MUSCLE_GROUPS.map((muscleGroup) => {
    const effectiveSets = counts.get(muscleGroup) ?? 0;
    let status: WeeklyVolumeStatus;
    let statusLabel: string;

    if (effectiveSets === 0) {
      status = 'untrained';
      statusLabel = '待安排';
    } else if (effectiveSets < MIN_OPTIMAL) {
      status = 'building';
      statusLabel = `还差 ${MIN_OPTIMAL - effectiveSets} 组进黄金区`;
    } else if (effectiveSets <= MAX_OPTIMAL) {
      status = 'optimal';
      statusLabel = '✅ 增肌黄金区';
    } else {
      status = 'overreaching';
      statusLabel = '⚠️ 超量注意恢复';
    }

    return {
      muscleGroup,
      effectiveSets,
      minOptimalSets: MIN_OPTIMAL,
      maxOptimalSets: MAX_OPTIMAL,
      status,
      statusLabel
    };
  });
}

export function recommendDefaultRestSeconds(exerciseName: string): 60 | 90 | 120 | 180 {
  if (/深蹲|传统硬拉|腿举/.test(exerciseName)) {
    return 180;
  }
  if (/罗马尼亚硬拉|卧推|划船|引体|推举|臀推|双杠|分腿蹲/.test(exerciseName)) {
    return 120;
  }
  if (/侧平举|夹胸|面拉|飞鸟|弯举|下压|臂屈伸|腿屈伸|腿弯举|提踵|卷腹|举腿|健腹轮|转体/.test(exerciseName)) {
    return 60;
  }
  return 90;
}

export function calculateHeartRateZones(age: number): HeartRateZoneGuide {
  const safeAge = Number.isFinite(age)
    ? Math.min(90, Math.max(14, Math.round(age)))
    : 25;
  const hrMax = Math.max(120, 220 - safeAge);
  return {
    age: safeAge,
    hrMax,
    zone2MinBpm: Math.round(hrMax * 0.6),
    zone2MaxBpm: Math.round(hrMax * 0.7),
    muscleSparingCapBpm: Math.round(hrMax * 0.75)
  };
}

export function buildExerciseProgressSeries(
  workouts: WorkoutLog[],
  exerciseName: string
): ExerciseProgressPoint[] {
  const targetKey = normalizeExerciseKey(exerciseName);
  if (!targetKey) return [];

  const activeStrength = workouts
    .filter((w) => w.deletedAt === null && w.category === 'strength')
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date) || a.updatedAt - b.updatedAt);

  const byDate = new Map<
    string,
    {
      bestWeightKg: number;
      bestEstimated1RmKg: number;
      sessionVolumeKg: number;
      workingSetsCount: number;
      topWeightKg: number;
      topReps: number;
    }
  >();

  for (const workout of activeStrength) {
    for (const ex of workout.exercises) {
      if (normalizeExerciseKey(ex.name) !== targetKey) continue;
      const workingSets = ex.sets.filter((s) => s.setType !== 'warmup' && s.reps > 0);
      if (workingSets.length === 0) continue;

      const acc = byDate.get(workout.date) ?? {
        bestWeightKg: 0,
        bestEstimated1RmKg: 0,
        sessionVolumeKg: 0,
        workingSetsCount: 0,
        topWeightKg: 0,
        topReps: 0
      };

      for (const set of workingSets) {
        const weight = Math.max(0, set.weightKg);
        const reps = Math.max(1, Math.round(set.reps));
        const e1rm = estimateOneRepMaxKg(weight, reps);

        acc.sessionVolumeKg += weight * reps;
        acc.workingSetsCount += 1;

        if (weight > acc.bestWeightKg) {
          acc.bestWeightKg = weight;
        }
        if (
          e1rm > acc.bestEstimated1RmKg ||
          (e1rm === acc.bestEstimated1RmKg && weight === 0 && reps > acc.topReps)
        ) {
          acc.bestEstimated1RmKg = e1rm;
          acc.topWeightKg = weight;
          acc.topReps = reps;
        }
      }

      byDate.set(workout.date, acc);
    }
  }

  return Array.from(byDate.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, agg]) => ({
      date,
      label: formatShortDate(date),
      bestWeightKg: Math.round(agg.bestWeightKg * 10) / 10,
      bestEstimated1RmKg: Math.round(agg.bestEstimated1RmKg * 10) / 10,
      sessionVolumeKg: Math.round(agg.sessionVolumeKg),
      workingSetsCount: agg.workingSetsCount,
      topSetText:
        agg.topWeightKg > 0 ? `${agg.topWeightKg}kg×${agg.topReps}` : `自重×${agg.topReps}`
    }));
}

export function listTrainedExerciseNames(workouts: WorkoutLog[]): string[] {
  const stats = new Map<string, { displayName: string; sessions: number; lastDate: string }>();

  for (const workout of workouts) {
    if (workout.deletedAt !== null || workout.category !== 'strength') continue;
    const seenInWorkout = new Set<string>();
    for (const ex of workout.exercises) {
      const key = normalizeExerciseKey(ex.name);
      if (!key || seenInWorkout.has(key)) continue;
      const hasWorking = ex.sets.some((s) => s.setType !== 'warmup' && s.reps > 0);
      if (!hasWorking) continue;
      seenInWorkout.add(key);

      const prev = stats.get(key);
      stats.set(key, {
        displayName: ex.name.trim(),
        sessions: (prev?.sessions ?? 0) + 1,
        lastDate: prev && prev.lastDate > workout.date ? prev.lastDate : workout.date
      });
    }
  }

  return Array.from(stats.values())
    .sort((a, b) => b.sessions - a.sessions || b.lastDate.localeCompare(a.lastDate))
    .map((item) => item.displayName);
}
