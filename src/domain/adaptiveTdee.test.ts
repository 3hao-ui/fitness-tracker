import { describe, expect, it } from 'vitest';
import type { MealLog, UserProfile, WeightLog } from '../types/models';
import {
  computeWeightTrendSeries,
  estimateAdaptiveTdee,
  evaluateWeeklyWeightRate
} from './adaptiveTdee';

const baseProfile: UserProfile = {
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
  targetCalories: 2150,
  targetProteinG: 135,
  targetCarbsG: 250,
  targetFatG: 60,
  includeWorkoutInBudget: true
};

function makeWeight(date: string, weightKg: number): WeightLog {
  return {
    id: `w-${date}`,
    date,
    weightKg,
    updatedAt: 1,
    deletedAt: null,
    syncStatus: 'synced'
  };
}

function makeMeal(date: string, calories: number): MealLog {
  return {
    id: `m-${date}`,
    date,
    mealType: 'lunch',
    title: '全天汇总',
    portionNote: '1日',
    calories,
    proteinG: 135,
    carbsG: 200,
    fatG: 55,
    items: [],
    source: 'manual',
    updatedAt: 1,
    deletedAt: null,
    syncStatus: 'synced'
  };
}

describe('adaptiveTdee domain engine', () => {
  it('computes gap-aware EWMA trend weight that smooths out single-day water spikes', () => {
    const weights: WeightLog[] = [
      makeWeight('2026-12-01', 75.0),
      makeWeight('2026-12-02', 74.9),
      makeWeight('2026-12-03', 76.2), // single salty meal water spike (+1.3kg)
      makeWeight('2026-12-04', 74.8)
    ];

    const series = computeWeightTrendSeries(weights);
    expect(series).toHaveLength(4);
    expect(series[0].trendWeightKg).toBe(75);
    // Trend absorbs only ~25% of the +1.3kg spike instead of jumping to 76.2
    expect(series[2].trendWeightKg).toBeLessThan(75.5);
    expect(series[2].trendWeightKg).toBeGreaterThan(75.0);
  });

  it('evaluates weekly weight loss rates against Helms 0.5%~1.0% BW/week guardrails', () => {
    // Losing ~0.55 kg/week at 75 kg -> ~ -0.73%/week -> optimal
    const optimalSeries = computeWeightTrendSeries([
      makeWeight('2026-12-01', 75.6),
      makeWeight('2026-12-04', 75.3),
      makeWeight('2026-12-08', 75.0),
      makeWeight('2026-12-11', 74.7)
    ]);
    const optimalEval = evaluateWeeklyWeightRate(optimalSeries, 'fat_loss');
    expect(optimalEval).not.toBeNull();
    expect(optimalEval?.status).toBe('optimal');

    // Aggressive crash diet losing >1.2 kg/week -> too_fast_muscle_risk
    const crashSeries = computeWeightTrendSeries([
      makeWeight('2026-12-01', 75.0),
      makeWeight('2026-12-05', 74.0),
      makeWeight('2026-12-09', 72.8),
      makeWeight('2026-12-13', 71.5)
    ]);
    const crashEval = evaluateWeeklyWeightRate(crashSeries, 'fat_loss');
    expect(crashEval?.status).toBe('too_fast_muscle_risk');
    expect(crashEval?.weeklyRatePercent).toBeLessThan(-1.0);
  });

  it('requires at least 5 complete logged meal days and 6 weight span days before unlocking adaptive TDEE', () => {
    const partial = estimateAdaptiveTdee({
      profile: baseProfile,
      meals: [makeMeal('2026-12-10', 1900), makeMeal('2026-12-11', 200)], // 200 kcal ignored (<600)
      weightLogs: [makeWeight('2026-12-10', 75.0), makeWeight('2026-12-12', 74.9)]
    });
    expect(partial.ready).toBe(false);
    expect(partial.loggedDays).toBe(1);
    expect(partial.weightSpanDays).toBe(2);
    expect(partial.adaptiveTdee).toBeNull();
  });

  it('back-calculates empirical adaptive TDEE from real intake and trend weight delta', () => {
    // Eating 2000 kcal/day for 10 days while trend drops ~0.5 kg over 10 days (~385 kcal/day deficit)
    // True empirical TDEE ~ 2385 kcal
    const dates = [
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
      '2026-12-05',
      '2026-12-06',
      '2026-12-07',
      '2026-12-08',
      '2026-12-09',
      '2026-12-10',
      '2026-12-11'
    ];
    const meals = dates.map((d) => makeMeal(d, 2000));
    const weights = dates.map((d, i) => makeWeight(d, Math.round((75.0 - i * 0.06) * 100) / 100));

    const result = estimateAdaptiveTdee({
      profile: baseProfile,
      meals,
      weightLogs: weights
    });

    expect(result.ready).toBe(true);
    expect(result.avgIntakeCalories).toBe(2000);
    expect(result.adaptiveTdee).not.toBeNull();
    expect(result.adaptiveTdee!).toBeGreaterThan(2200);
    expect(result.adaptiveTdee!).toBeLessThan(2600);
    expect(result.suggestedTargetCalories).toBeGreaterThanOrEqual(1738);
  });
});
