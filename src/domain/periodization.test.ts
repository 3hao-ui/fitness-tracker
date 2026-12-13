import { describe, expect, it } from 'vitest';
import type { UserProfile } from '../types/models';
import { buildDefaultPhasePreset, evaluatePhaseProgress } from './periodization';

const baseProfile: UserProfile = {
  id: 'current',
  updatedAt: 1,
  deletedAt: null,
  syncStatus: 'pending',
  gender: 'male',
  age: 27,
  heightCm: 178,
  weightKg: 76,
  activityLevel: 'moderate',
  goalType: 'fat_loss',
  targetCalories: 2050,
  targetProteinG: 145,
  targetCarbsG: 220,
  targetFatG: 60,
  includeWorkoutInBudget: true
};

describe('Multi-month periodization phase engine', () => {
  it('builds smart default presets for cut, lean_bulk, and maintain phases', () => {
    const cut = buildDefaultPhasePreset({
      profile: baseProfile,
      type: 'cut',
      currentDate: '2026-12-01',
      currentWeightKg: 76,
      currentBodyFatPercent: 18
    });
    expect(cut.type).toBe('cut');
    expect(cut.durationWeeks).toBe(12);
    expect(cut.targetBodyFatPercent).toBe(12);
    expect(cut.targetWeightKg).toBeLessThan(76);
    expect(cut.targetWeightKg).toBeGreaterThanOrEqual(68.5);

    const bulk = buildDefaultPhasePreset({
      profile: baseProfile,
      type: 'lean_bulk',
      currentDate: '2026-12-01',
      currentWeightKg: 70
    });
    expect(bulk.type).toBe('lean_bulk');
    expect(bulk.durationWeeks).toBe(16);
    expect(bulk.targetWeightKg).toBeGreaterThan(70);

    const maintain = buildDefaultPhasePreset({
      profile: baseProfile,
      type: 'maintain',
      currentDate: '2026-12-01',
      currentWeightKg: 70
    });
    expect(maintain.durationWeeks).toBe(3);
    expect(maintain.targetWeightKg).toBe(70);
  });

  it('evaluates mid-cut progress, ETA weeks, and triggers 12-week diet break reminder', () => {
    const phase = {
      type: 'cut' as const,
      title: '12周腹肌刷脂期',
      startDate: '2026-09-01',
      durationWeeks: 12,
      startWeightKg: 76,
      targetWeightKg: 70,
      startBodyFatPercent: 18,
      targetBodyFatPercent: 12
    };

    const mid = evaluatePhaseProgress({
      phase,
      currentDate: '2026-10-13', // 42 days = 6 weeks
      currentTrendWeightKg: 73,
      currentBodyFatPercent: 15,
      weeklyChangeKg: -0.5,
      gender: 'male'
    });
    expect(mid.currentWeek).toBe(7);
    expect(mid.timeProgressPercent).toBe(50);
    expect(mid.goalProgressPercent).toBe(50);
    expect(mid.bodyFatProgressPercent).toBe(50);
    expect(mid.etaWeeks).toBe(6);
    expect(mid.shouldTransitionToMaintain).toBe(false);
    expect(mid.transitionTip).toBeNull();

    const longCut = evaluatePhaseProgress({
      phase,
      currentDate: '2026-11-26', // 86 days (>= 84 days)
      currentTrendWeightKg: 71.2,
      weeklyChangeKg: -0.3,
      gender: 'male'
    });
    expect(longCut.shouldTransitionToMaintain).toBe(true);
    expect(longCut.transitionTip).toContain('维持巩固期');
  });

  it('triggers transition recommendation when lean bulk reaches body fat ceiling or goal', () => {
    const bulkPhase = {
      type: 'lean_bulk' as const,
      title: '16周干净增肌期',
      startDate: '2026-08-01',
      durationWeeks: 16,
      startWeightKg: 70,
      targetWeightKg: 73
    };

    const highBf = evaluatePhaseProgress({
      phase: bulkPhase,
      currentDate: '2026-10-01',
      currentTrendWeightKg: 71.8,
      currentBodyFatPercent: 18,
      weeklyChangeKg: 0.25,
      gender: 'male'
    });
    expect(highBf.shouldTransitionToMaintain).toBe(true);
    expect(highBf.transitionTip).toContain('Mini-Cut');
  });

  it('tracks maintenance band and completion reminder', () => {
    const maintainPhase = {
      type: 'maintain' as const,
      title: '3周代谢维持巩固期',
      startDate: '2026-12-01',
      durationWeeks: 3,
      startWeightKg: 70,
      targetWeightKg: 70
    };

    const done = evaluatePhaseProgress({
      phase: maintainPhase,
      currentDate: '2026-12-23',
      currentTrendWeightKg: 70.4,
      gender: 'male'
    });
    expect(done.isWithinMaintainBand).toBe(true);
    expect(done.timeProgressPercent).toBe(100);
    expect(done.transitionTip).toContain('维持巩固期已完成');
  });
});
