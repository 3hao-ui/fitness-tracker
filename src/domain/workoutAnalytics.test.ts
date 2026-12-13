import { describe, expect, it } from 'vitest';
import type { WorkoutLog } from '../types/models';
import { getWeekDateRange } from '../utils/date';
import {
  buildExerciseHistoryMap,
  buildExerciseProgressSeries,
  calculateHeartRateZones,
  estimateOneRepMaxKg,
  evaluateSetPr,
  inferExerciseMuscleGroup,
  listTrainedExerciseNames,
  recommendDefaultRestSeconds,
  summarizeWeeklyMuscleSets
} from './workoutAnalytics';

function makeStrengthWorkout(
  id: string,
  date: string,
  updatedAt: number,
  exercises: WorkoutLog['exercises'],
  deletedAt: number | null = null
): WorkoutLog {
  return {
    id,
    date,
    category: 'strength',
    title: id,
    durationMinutes: 50,
    metValue: 4.8,
    caloriesBurned: 300,
    isManualCalories: false,
    totalVolumeKg: 1000,
    exercises,
    updatedAt,
    deletedAt,
    syncStatus: 'synced'
  };
}

describe('workoutAnalytics domain engine', () => {
  it('calculates Epley estimated 1RM accurately and guards edge values', () => {
    expect(estimateOneRepMaxKg(0, 10)).toBe(0);
    expect(estimateOneRepMaxKg(60, 0)).toBe(0);
    expect(estimateOneRepMaxKg(-50, 8)).toBe(0);
    expect(estimateOneRepMaxKg(100, 1)).toBe(100);
    // 60 * (1 + 10/30) = 80.0
    expect(estimateOneRepMaxKg(60, 10)).toBe(80);
    // 100 * (1 + 6/30) = 120.0
    expect(estimateOneRepMaxKg(100, 6)).toBe(120);
    // Caps reps at 30 -> 50 * (1 + 30/30) = 100
    expect(estimateOneRepMaxKg(50, 45)).toBe(100);
  });

  it('builds chronological exercise history excluding warmup sets and deleted workouts and evaluates PRs', () => {
    const workouts: WorkoutLog[] = [
      makeStrengthWorkout('w-older', '2026-12-08', 100, [
        {
          name: '平板杠铃卧推',
          muscleGroup: '胸部',
          sets: [
            { weightKg: 40, reps: 10, setType: 'warmup' },
            { weightKg: 60, reps: 8, setType: 'working' },
            { weightKg: 60, reps: 8, setType: 'working' }
          ]
        },
        {
          name: '引体向上',
          muscleGroup: '背部',
          sets: [{ weightKg: 0, reps: 8, setType: 'working' }]
        }
      ]),
      makeStrengthWorkout('w-newer', '2026-12-11', 200, [
        {
          name: '平板杠铃卧推',
          muscleGroup: '胸部',
          sets: [
            { weightKg: 40, reps: 10, setType: 'warmup' },
            { weightKg: 65, reps: 8, setType: 'working' },
            { weightKg: 60, reps: 10, setType: 'working' }
          ]
        }
      ]),
      makeStrengthWorkout(
        'w-deleted',
        '2026-12-12',
        300,
        [
          {
            name: '平板杠铃卧推',
            muscleGroup: '胸部',
            sets: [{ weightKg: 140, reps: 5, setType: 'working' }]
          }
        ],
        301
      )
    ];

    const history = buildExerciseHistoryMap(workouts);
    const bench = history.get('平板杠铃卧推');
    expect(bench).toBeDefined();
    expect(bench?.lastDate).toBe('2026-12-11');
    expect(bench?.sessionsCount).toBe(2);
    expect(bench?.lastWorkingSets).toHaveLength(2);
    expect(bench?.bestWeightKg).toBe(65);
    // 65 * (1 + 8/30) = 82.3
    expect(bench?.bestEstimated1RmKg).toBe(82.3);

    // No PR on warmup set even with huge weight
    expect(evaluateSetPr({ weightKg: 100, reps: 5, setType: 'warmup' }, bench).isPr).toBe(false);

    // No PR when matching previous best
    expect(evaluateSetPr({ weightKg: 65, reps: 8, setType: 'working' }, bench).isPr).toBe(false);

    // Beats both weight & 1RM -> 重量 & 1RM 新纪录 PR!
    const bothPr = evaluateSetPr({ weightKg: 67.5, reps: 8, setType: 'working' }, bench);
    expect(bothPr.isPr).toBe(true);
    expect(bothPr.badgeLabel).toContain('重量 & 1RM');

    // Beats 1RM via more reps at lower weight -> 预估 1RM PR!
    // 62.5 * (1 + 10/30) = 83.3 > 82.3
    const rmPr = evaluateSetPr({ weightKg: 62.5, reps: 10, setType: 'working' }, bench);
    expect(rmPr.isPr).toBe(true);
    expect(rmPr.badgeLabel).toContain('1RM PR');

    // Beats max weight at low reps -> 最大重量 PR!
    // 70 * (1 + 2/30) = 74.7 < 82.3
    const weightPr = evaluateSetPr({ weightKg: 70, reps: 2, setType: 'working' }, bench);
    expect(weightPr.isPr).toBe(true);
    expect(weightPr.badgeLabel).toContain('最大重量 PR');

    // Bodyweight exercise PR
    const pullUp = history.get('引体向上');
    expect(pullUp?.bestRepsAtBodyweight).toBe(8);
    const bwPr = evaluateSetPr({ weightKg: 0, reps: 10, setType: 'working' }, pullUp);
    expect(bwPr.isPr).toBe(true);
    expect(bwPr.badgeLabel).toContain('单组次数 PR');

    // Brand-new exercise with no prior history -> no fake PR
    expect(evaluateSetPr({ weightKg: 80, reps: 10 }, undefined).isPr).toBe(false);
  });

  it('infers muscle groups accurately including Romanian Deadlift -> 腿臀 and summarizes weekly effective sets', () => {
    expect(inferExerciseMuscleGroup('罗马尼亚硬拉')).toBe('腿臀');
    expect(inferExerciseMuscleGroup('传统硬拉')).toBe('背部');
    expect(inferExerciseMuscleGroup('史密斯斜板推胸')).toBe('胸部');
    expect(inferExerciseMuscleGroup('哑铃侧平举', '肩')).toBe('肩部');

    const weekWorkouts: WorkoutLog[] = [
      makeStrengthWorkout('w1', '2026-12-08', 1, [
        {
          name: '平板杠铃卧推',
          muscleGroup: '胸部',
          sets: [
            { weightKg: 40, reps: 10, setType: 'warmup' }, // excluded
            ...Array.from({ length: 12 }, () => ({ weightKg: 60, reps: 8 }))
          ]
        },
        {
          name: '杠铃深蹲',
          muscleGroup: '腿臀',
          sets: Array.from({ length: 6 }, () => ({ weightKg: 80, reps: 8 }))
        },
        {
          name: '哑铃侧平举',
          muscleGroup: '肩部',
          sets: Array.from({ length: 22 }, () => ({ weightKg: 8, reps: 15 }))
        }
      ])
    ];

    const summary = summarizeWeeklyMuscleSets(weekWorkouts);
    expect(summary).toHaveLength(6);

    const chest = summary.find((s) => s.muscleGroup === '胸部');
    const legs = summary.find((s) => s.muscleGroup === '腿臀');
    const shoulders = summary.find((s) => s.muscleGroup === '肩部');
    const core = summary.find((s) => s.muscleGroup === '核心');

    expect(chest?.effectiveSets).toBe(12);
    expect(chest?.status).toBe('optimal');
    expect(legs?.effectiveSets).toBe(6);
    expect(legs?.status).toBe('building');
    expect(shoulders?.effectiveSets).toBe(22);
    expect(shoulders?.status).toBe('overreaching');
    expect(core?.effectiveSets).toBe(0);
    expect(core?.status).toBe('untrained');
  });

  it('recommends sensible default rest timers and calculates age-based Zone 2 heart rate zones', () => {
    expect(recommendDefaultRestSeconds('杠铃深蹲')).toBe(180);
    expect(recommendDefaultRestSeconds('平板杠铃卧推')).toBe(120);
    expect(recommendDefaultRestSeconds('哑铃侧平举')).toBe(60);
    expect(recommendDefaultRestSeconds('自定义动作')).toBe(90);

    // Age 26: HRmax = 194, Zone 2 (60%~70%) = 116 ~ 136, Cap (75%) = 146
    expect(calculateHeartRateZones(26)).toEqual({
      age: 26,
      hrMax: 194,
      zone2MinBpm: 116,
      zone2MaxBpm: 136,
      muscleSparingCapBpm: 146
    });
  });

  it('computes Monday-Sunday ISO week bounds via getWeekDateRange', () => {
    // 2026-12-13 is Sunday -> Monday 2026-12-07 .. Sunday 2026-12-13
    expect(getWeekDateRange('2026-12-13')).toEqual({
      weekStart: '2026-12-07',
      weekEnd: '2026-12-13',
      label: '12/7 ~ 12/13'
    });
    // 2026-12-07 is Monday -> same week
    expect(getWeekDateRange('2026-12-07').weekStart).toBe('2026-12-07');
    expect(getWeekDateRange('2026-12-07').weekEnd).toBe('2026-12-13');
  });

  it('builds chronological per-exercise 1RM & tonnage progress series and lists trained exercise names', () => {
    const workouts: WorkoutLog[] = [
      makeStrengthWorkout('w1', '2026-12-01', 1, [
        {
          name: '平板杠铃卧推',
          muscleGroup: '胸部',
          sets: [
            { weightKg: 40, reps: 10, setType: 'warmup' },
            { weightKg: 60, reps: 8, setType: 'working' },
            { weightKg: 60, reps: 8, setType: 'working' }
          ]
        }
      ]),
      makeStrengthWorkout('w2', '2026-12-08', 2, [
        {
          name: '平板杠铃卧推',
          muscleGroup: '胸部',
          sets: [
            { weightKg: 65, reps: 8, setType: 'working' },
            { weightKg: 65, reps: 8, setType: 'working' }
          ]
        },
        {
          name: '杠铃深蹲',
          muscleGroup: '腿臀',
          sets: [{ weightKg: 90, reps: 5, setType: 'working' }]
        }
      ])
    ];

    const series = buildExerciseProgressSeries(workouts, '平板杠铃卧推');
    expect(series).toHaveLength(2);
    expect(series[0].date).toBe('2026-12-01');
    expect(series[0].sessionVolumeKg).toBe(960); // excludes 40x10 warmup
    expect(series[1].bestWeightKg).toBe(65);
    expect(series[1].bestEstimated1RmKg).toBe(82.3);
    expect(series[1].topSetText).toBe('65kg×8');

    const names = listTrainedExerciseNames(workouts);
    expect(names[0]).toBe('平板杠铃卧推');
    expect(names).toContain('杠铃深蹲');
  });
});
