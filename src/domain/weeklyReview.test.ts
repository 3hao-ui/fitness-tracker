import { describe, expect, it } from 'vitest';
import type { DailyStatusLog, MealLog, UserProfile, WeightLog, WorkoutLog } from '../types/models';
import { buildWeeklyReviewReport } from './weeklyReview';

const profile: UserProfile = {
  id: 'current',
  updatedAt: 1,
  deletedAt: null,
  syncStatus: 'synced',
  gender: 'male',
  age: 26,
  heightCm: 178,
  weightKg: 75,
  activityLevel: 'moderate',
  goalType: 'fat_loss',
  targetCalories: 2000,
  targetProteinG: 140,
  targetCarbsG: 220,
  targetFatG: 55,
  includeWorkoutInBudget: true
};

describe('weeklyReview report engine', () => {
  it('aggregates weekly nutrition, MPS pulses, tonnage, honest PR count, muscle balance, and sleep', () => {
    const weekMeals: MealLog[] = [
      {
        id: 'm1',
        date: '2026-12-08',
        mealType: 'breakfast',
        title: '早餐',
        portionNote: '1份',
        calories: 600,
        proteinG: 40,
        carbsG: 65,
        fatG: 15,
        fiberG: 10,
        items: [],
        source: 'preset',
        updatedAt: 1,
        deletedAt: null,
        syncStatus: 'synced'
      },
      {
        id: 'm2',
        date: '2026-12-08',
        mealType: 'lunch',
        title: '午餐',
        portionNote: '1份',
        calories: 1300,
        proteinG: 100,
        carbsG: 150,
        fatG: 30,
        fiberG: 16,
        items: [],
        source: 'preset',
        updatedAt: 2,
        deletedAt: null,
        syncStatus: 'synced'
      }
    ];

    const allWorkouts: WorkoutLog[] = [
      // Prior week baseline
      {
        id: 'w-prev',
        date: '2026-12-04',
        category: 'strength',
        title: '推胸基线',
        durationMinutes: 50,
        metValue: 4.8,
        caloriesBurned: 300,
        isManualCalories: false,
        totalVolumeKg: 1920,
        exercises: [
          {
            name: '平板杠铃卧推',
            muscleGroup: '胸部',
            sets: Array.from({ length: 4 }, () => ({ weightKg: 60, reps: 8 }))
          }
        ],
        updatedAt: 1,
        deletedAt: null,
        syncStatus: 'synced'
      },
      // Current week session that beats bench PR (65kg x 8)
      {
        id: 'w-curr-1',
        date: '2026-12-09',
        category: 'strength',
        title: '推胸突破',
        durationMinutes: 55,
        metValue: 4.8,
        caloriesBurned: 330,
        isManualCalories: false,
        totalVolumeKg: 2600,
        exercises: [
          {
            name: '平板杠铃卧推',
            muscleGroup: '胸部',
            sets: Array.from({ length: 10 }, () => ({ weightKg: 65, reps: 8 }))
          }
        ],
        updatedAt: 2,
        deletedAt: null,
        syncStatus: 'synced'
      },
      {
        id: 'w-curr-cardio',
        date: '2026-12-10',
        category: 'cardio',
        title: '跑步机爬坡快走',
        durationMinutes: 40,
        metValue: 6.3,
        caloriesBurned: 315,
        isManualCalories: false,
        totalVolumeKg: 0,
        exercises: [],
        updatedAt: 3,
        deletedAt: null,
        syncStatus: 'synced'
      }
    ];

    const weights: WeightLog[] = [
      { id: 'wt1', date: '2026-12-07', weightKg: 75.5, updatedAt: 1, deletedAt: null, syncStatus: 'synced' },
      { id: 'wt2', date: '2026-12-13', weightKg: 75.0, updatedAt: 2, deletedAt: null, syncStatus: 'synced' }
    ];

    const statuses: DailyStatusLog[] = [
      {
        id: 'status-2026-12-08',
        date: '2026-12-08',
        waterMl: 3000,
        carbDayType: 'standard',
        sleepHours: 6.0,
        updatedAt: 1,
        deletedAt: null,
        syncStatus: 'synced'
      },
      {
        id: 'status-2026-12-09',
        date: '2026-12-09',
        waterMl: 3200,
        carbDayType: 'standard',
        sleepHours: 7.0,
        updatedAt: 2,
        deletedAt: null,
        syncStatus: 'synced'
      }
    ];

    const report = buildWeeklyReviewReport({
      weekStart: '2026-12-07',
      weekEnd: '2026-12-13',
      profile,
      weekMeals,
      allWorkoutsUpToWeekEnd: allWorkouts,
      recentWeights: weights,
      weekStatuses: statuses
    });

    expect(report.loggedMealDays).toBe(1);
    expect(report.avgIntakeCalories).toBe(1900);
    expect(report.avgProteinG).toBe(140);
    expect(report.avgFiberG).toBe(26);
    expect(report.proteinGoalHitDays).toBe(1);
    expect(report.totalMpsPulses).toBe(2); // breakfast 40g + lunch 100g >= 30g
    expect(report.workoutSessionsCount).toBe(2);
    expect(report.strengthSessionsCount).toBe(1);
    expect(report.cardioMinutes).toBe(40);
    expect(report.totalStrengthVolumeKg).toBe(2600);
    expect(report.weeklyPrCount).toBe(1);
    expect(report.optimalMuscles).toContain('胸部');
    expect(report.laggingMuscles).toContain('背部');
    expect(report.avgSleepHours).toBe(6.5);
    expect(report.actionItems.length).toBeGreaterThanOrEqual(1);
  });
});
