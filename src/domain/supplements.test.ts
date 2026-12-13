import { describe, expect, it } from 'vitest';
import type { DailyStatusLog } from '../types/models';
import { shiftDateStr } from '../utils/date';
import {
  calculateCaffeineGuidance,
  calculateCreatineSaturation
} from './supplements';

describe('ISSN supplements domain helpers', () => {
  it('computes 3~6 mg/kg caffeine dose range and flags sleep cutoff at >=16:00', () => {
    const morning = calculateCaffeineGuidance(75, 10);
    expect(morning.minMg).toBe(225);
    expect(morning.maxMg).toBe(450);
    expect(morning.ceilingMg).toBe(675);
    expect(morning.isLateForSleep).toBe(false);
    expect(morning.sleepCutoffNote).toBeNull();

    const evening = calculateCaffeineGuidance(75, 18);
    expect(evening.isLateForSleep).toBe(true);
    expect(evening.sleepCutoffNote).toContain('16:00');
  });

  it('tracks 28-day creatine saturation percent, streak, and intracellular water phase tip', () => {
    const today = '2026-12-13';
    const statuses: DailyStatusLog[] = [0, -1, -2, -3, -4].map((offset) => {
      const date = shiftDateStr(today, offset);
      return {
        id: `status-${date}`,
        date,
        waterMl: 2500,
        carbDayType: 'standard',
        creatineTaken: true,
        updatedAt: 1,
        deletedAt: null,
        syncStatus: 'synced'
      };
    });

    const early = calculateCreatineSaturation(statuses, today);
    expect(early.takenToday).toBe(true);
    expect(early.takenDaysLast28).toBe(5);
    expect(early.streakDays).toBe(5);
    expect(early.saturationPercent).toBe(Math.round((5 / 21) * 100));
    expect(early.phaseTip).toContain('而非长脂肪');

    // Full saturation (>=21 days)
    const fullStatuses: DailyStatusLog[] = Array.from({ length: 22 }, (_, i) => {
      const date = shiftDateStr(today, -i);
      return {
        id: `status-${date}`,
        date,
        waterMl: 2500,
        carbDayType: 'standard',
        creatineTaken: true,
        updatedAt: 1,
        deletedAt: null,
        syncStatus: 'synced'
      };
    });
    const saturated = calculateCreatineSaturation(fullStatuses, today);
    expect(saturated.saturationPercent).toBe(100);
    expect(saturated.phaseTip).toContain('满饱和');
  });
});
