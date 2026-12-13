import { describe, expect, it } from 'vitest';
import type { DailyStatusLog, StrengthSet } from '../types/models';
import {
  applyActiveDeloadToExercises,
  evaluateRecoveryAndRefeed
} from './recoveryCoach';

function makeStatus(
  date: string,
  overrides: Partial<DailyStatusLog> = {}
): DailyStatusLog {
  return {
    id: `status-${date}`,
    date,
    waterMl: 2500,
    carbDayType: 'standard',
    updatedAt: 1,
    deletedAt: null,
    syncStatus: 'synced',
    ...overrides
  };
}

describe('recoveryCoach domain logic', () => {
  it('flags Nedeltcheva sleep muscle-loss warning when sleepHours < 6.5 during fat loss', () => {
    const today = makeStatus('2026-12-13', { sleepHours: 5.5, readiness: 'fatigued' });
    const res = evaluateRecoveryAndRefeed({
      profile: { goalType: 'fat_loss' },
      todayStatus: today,
      recentStatuses: [today]
    });

    expect(res.sleepAlert).toContain('6.5h');
    expect(res.sleepAlert).toContain('瘦体重');
    expect(res.suggestRefeed).toBe(true);
    expect(res.suggestDeload).toBe(true);
  });

  it('suggests Refeed after >=3 low-carb days or aggressive weekly weight drop >1.0%', () => {
    const recent = [
      makeStatus('2026-12-09', { carbDayType: 'low' }),
      makeStatus('2026-12-10', { carbDayType: 'low' }),
      makeStatus('2026-12-11', { carbDayType: 'low' }),
      makeStatus('2026-12-12', { carbDayType: 'standard' })
    ];

    const res = evaluateRecoveryAndRefeed({
      profile: { goalType: 'fat_loss' },
      todayStatus: makeStatus('2026-12-13', { sleepHours: 7.5, readiness: 'normal' }),
      recentStatuses: recent
    });

    expect(res.sleepAlert).toBeNull();
    expect(res.suggestRefeed).toBe(true);
    expect(res.refeedReason).toContain('3 天低碳');

    // Already on high-carb day -> no redundant refeed banner
    const alreadyHigh = evaluateRecoveryAndRefeed({
      profile: { goalType: 'fat_loss' },
      todayStatus: makeStatus('2026-12-13', { carbDayType: 'high', sleepHours: 8 }),
      recentStatuses: recent
    });
    expect(alreadyHigh.suggestRefeed).toBe(false);
  });

  it('applies PeerJ 2024 active deload by preserving 100% weight, halving working sets, and setting RIR 3', () => {
    const exercises: Array<{ name: string; sets: StrengthSet[] }> = [
      {
        name: '平板杠铃卧推',
        sets: [
          { weightKg: 40, reps: 10, setType: 'warmup' as const },
          { weightKg: 80, reps: 8, setType: 'working' as const, rir: 1 },
          { weightKg: 80, reps: 8, setType: 'working' as const, rir: 1 },
          { weightKg: 80, reps: 8, setType: 'working' as const, rir: 0 },
          { weightKg: 80, reps: 8, setType: 'working' as const, rir: 0 }
        ]
      },
      {
        name: '哑铃侧平举',
        sets: Array.from({ length: 5 }, () => ({
          weightKg: 10,
          reps: 15,
          setType: 'working' as const
        }))
      }
    ];

    const deloaded = applyActiveDeloadToExercises(exercises);
    // 1 warmup preserved + 4 working sets -> 2 working sets at 80kg with RIR 3
    expect(deloaded[0].sets).toHaveLength(3);
    expect(deloaded[0].sets[0].setType).toBe('warmup');
    expect(deloaded[0].sets[1]).toMatchObject({ weightKg: 80, reps: 8, setType: 'working', rir: 3 });
    expect(deloaded[0].sets[2]).toMatchObject({ weightKg: 80, reps: 8, setType: 'working', rir: 3 });

    // 5 working sets -> 3 working sets at 10kg with RIR 3
    expect(deloaded[1].sets).toHaveLength(3);
    expect(deloaded[1].sets.every((s) => s.weightKg === 10 && s.rir === 3)).toBe(true);
  });
});
