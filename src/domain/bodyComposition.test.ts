import { describe, expect, it } from 'vitest';
import type { BodyMeasurementLog } from '../types/models';
import {
  calculateFfmiMetrics,
  calculateUsNavyBodyFatPercent,
  evaluateRecompComparison
} from './bodyComposition';

describe('bodyComposition domain formulas (US Navy BF% & FFMI)', () => {
  it('computes accurate US Navy body fat percentage for male and female profiles', () => {
    // Male: 178 cm, waist 78 cm, neck 38 cm -> ~10.6%
    const maleBf = calculateUsNavyBodyFatPercent({
      gender: 'male',
      heightCm: 178,
      waistCm: 78,
      neckCm: 38
    });
    expect(maleBf).toBe(10.6);

    // Female: 165 cm, waist 66 cm, hip 94 cm, neck 32 cm -> ~22.2%
    const femaleBf = calculateUsNavyBodyFatPercent({
      gender: 'female',
      heightCm: 165,
      waistCm: 66,
      neckCm: 32,
      hipCm: 94
    });
    expect(femaleBf).toBe(22.2);

    // Invalid inputs return null
    expect(
      calculateUsNavyBodyFatPercent({ gender: 'male', heightCm: 178, waistCm: 38, neckCm: 38 })
    ).toBeNull();
    expect(
      calculateUsNavyBodyFatPercent({ gender: 'female', heightCm: 165, waistCm: 66, neckCm: 32 })
    ).toBeNull();
  });

  it('computes lean mass, FFMI, height-normalized FFMI, and natural muscularity tier', () => {
    // Male: 178 cm, 75 kg, 12% BF -> fat 9.0 kg, lean 66.0 kg, FFMI = 66 / 1.78^2 = 20.8, norm = 20.9
    const metrics = calculateFfmiMetrics({
      gender: 'male',
      heightCm: 178,
      weightKg: 75,
      bodyFatPercent: 12
    });
    expect(metrics).not.toBeNull();
    expect(metrics?.fatMassKg).toBe(9);
    expect(metrics?.leanMassKg).toBe(66);
    expect(metrics?.ffmi).toBe(20.8);
    expect(metrics?.normalizedFfmi).toBe(21);
    expect(metrics?.tierLabel).toBe('进阶健美身材');
  });

  it('detects body recomposition win when waist shrinks while lean mass holds or rises', () => {
    const older: BodyMeasurementLog = {
      id: 'measure-2026-11-15',
      date: '2026-11-15',
      weightKg: 75.0,
      waistCm: 82.0,
      neckCm: 38.0,
      bodyFatPercent: 14.5,
      leanMassKg: 64.1,
      updatedAt: 1,
      deletedAt: null,
      syncStatus: 'synced'
    };
    const newer: BodyMeasurementLog = {
      id: 'measure-2026-12-13',
      date: '2026-12-13',
      weightKg: 74.8,
      waistCm: 78.5,
      neckCm: 38.0,
      bodyFatPercent: 11.2,
      leanMassKg: 66.4,
      updatedAt: 2,
      deletedAt: null,
      syncStatus: 'synced'
    };

    const recomp = evaluateRecompComparison(older, newer);
    expect(recomp.waistDeltaCm).toBe(-3.5);
    expect(recomp.leanMassDeltaKg).toBe(2.3);
    expect(recomp.headline).toContain('体态重组');
  });
});
