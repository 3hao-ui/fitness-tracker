import type { BodyMeasurementLog, Gender } from '../types/models';

export interface FfmiMetrics {
  fatMassKg: number;
  leanMassKg: number;
  ffmi: number;
  normalizedFfmi: number;
  tierLabel: string;
}

export interface RecompSummary {
  waistDeltaCm: number;
  weightDeltaKg: number | null;
  bodyFatDeltaPercent: number | null;
  leanMassDeltaKg: number | null;
  headline: string;
}

function roundOne(value: number): number {
  return Math.round(value * 10) / 10;
}

/**
 * Hodgdon & Beckett U.S. Navy Body Fat % Formula (metric cm).
 * Male:   495 / (1.0324 - 0.19077 * log10(waist - neck) + 0.15456 * log10(height)) - 450
 * Female: 495 / (1.29579 - 0.35004 * log10(waist + hip - neck) + 0.22100 * log10(height)) - 450
 */
export function calculateUsNavyBodyFatPercent(params: {
  gender: Gender;
  heightCm: number;
  waistCm: number;
  neckCm: number;
  hipCm?: number;
}): number | null {
  const { gender, heightCm, waistCm, neckCm, hipCm } = params;

  if (
    !Number.isFinite(heightCm) ||
    !Number.isFinite(waistCm) ||
    !Number.isFinite(neckCm) ||
    heightCm < 100 ||
    heightCm > 250 ||
    waistCm <= 0 ||
    neckCm <= 0
  ) {
    return null;
  }

  let rawBf: number;
  if (gender === 'male') {
    const diff = waistCm - neckCm;
    if (diff <= 2) return null;
    const denom = 1.0324 - 0.19077 * Math.log10(diff) + 0.15456 * Math.log10(heightCm);
    if (denom <= 0) return null;
    rawBf = 495 / denom - 450;
  } else {
    if (!Number.isFinite(hipCm) || !hipCm || hipCm <= 0) return null;
    const sum = waistCm + hipCm - neckCm;
    if (sum <= 5) return null;
    const denom = 1.29579 - 0.35004 * Math.log10(sum) + 0.221 * Math.log10(heightCm);
    if (denom <= 0) return null;
    rawBf = 495 / denom - 450;
  }

  if (!Number.isFinite(rawBf)) return null;
  return roundOne(Math.min(55, Math.max(3, rawBf)));
}

export function classifyFfmiTier(normalizedFfmi: number, gender: Gender): string {
  if (gender === 'male') {
    if (normalizedFfmi < 18) return '起步塑形期';
    if (normalizedFfmi < 20) return '规律训练水平';
    if (normalizedFfmi < 22) return '进阶健美身材';
    if (normalizedFfmi < 24) return '精英自然健美水平';
    return '接近自然基因极限 (24~25+)';
  }
  if (normalizedFfmi < 14.5) return '起步塑形期';
  if (normalizedFfmi < 16) return '紧致运动线条';
  if (normalizedFfmi < 18) return '进阶女子形体水平';
  return '精英自然女子健美水平';
}

/**
 * Kouri et al. (1995) Fat-Free Mass Index & Height-Normalized FFMI (standardized to 1.80 m).
 */
export function calculateFfmiMetrics(params: {
  gender: Gender;
  heightCm: number;
  weightKg: number;
  bodyFatPercent: number;
}): FfmiMetrics | null {
  const { gender, heightCm, weightKg, bodyFatPercent } = params;
  if (
    !Number.isFinite(heightCm) ||
    !Number.isFinite(weightKg) ||
    !Number.isFinite(bodyFatPercent) ||
    heightCm < 100 ||
    weightKg <= 20 ||
    bodyFatPercent < 3 ||
    bodyFatPercent > 60
  ) {
    return null;
  }

  const fatMassKg = roundOne(weightKg * (bodyFatPercent / 100));
  const leanMassKg = roundOne(weightKg - fatMassKg);
  const heightM = heightCm / 100;
  const rawFfmi = leanMassKg / (heightM * heightM);
  const rawNormalizedFfmi = rawFfmi + 6.1 * (1.8 - heightM);
  const ffmi = roundOne(rawFfmi);
  const normalizedFfmi = roundOne(rawNormalizedFfmi);

  return {
    fatMassKg,
    leanMassKg,
    ffmi,
    normalizedFfmi,
    tierLabel: classifyFfmiTier(normalizedFfmi, gender)
  };
}

export function evaluateRecompComparison(
  older: BodyMeasurementLog,
  newer: BodyMeasurementLog
): RecompSummary {
  const waistDeltaCm = roundOne(newer.waistCm - older.waistCm);
  const weightDeltaKg =
    typeof older.weightKg === 'number' && typeof newer.weightKg === 'number'
      ? roundOne(newer.weightKg - older.weightKg)
      : null;
  const bodyFatDeltaPercent =
    typeof older.bodyFatPercent === 'number' && typeof newer.bodyFatPercent === 'number'
      ? roundOne(newer.bodyFatPercent - older.bodyFatPercent)
      : null;
  const leanMassDeltaKg =
    typeof older.leanMassKg === 'number' && typeof newer.leanMassKg === 'number'
      ? roundOne(newer.leanMassKg - older.leanMassKg)
      : null;

  let headline: string;
  if (waistDeltaCm <= -0.5 && (leanMassDeltaKg === null || leanMassDeltaKg >= -0.2)) {
    headline = `🔥 理想体态重组信号：腰围缩小 ${Math.abs(waistDeltaCm).toFixed(1)} cm${
      leanMassDeltaKg !== null && leanMassDeltaKg >= 0
        ? `，同时瘦体重稳增 +${leanMassDeltaKg.toFixed(1)} kg`
        : '，且瘦体重高度稳固'
    }！`;
  } else if (waistDeltaCm <= -0.5) {
    headline = `✅ 减脂进度清晰：腰围缩小 ${Math.abs(waistDeltaCm).toFixed(1)} cm，注意保足蛋白与力量强度稳住肌肉量。`;
  } else if (leanMassDeltaKg !== null && leanMassDeltaKg >= 0.4 && waistDeltaCm <= 1.0) {
    headline = `💪 高质量干净增肌：瘦体重增加 +${leanMassDeltaKg.toFixed(1)} kg，腰围控制得当。`;
  } else if (waistDeltaCm >= 1.5) {
    headline = `⚠️ 腰围增长 +${waistDeltaCm.toFixed(1)} cm，若非刻意大盈余增肌，建议核对热量盈余与日常步数。`;
  } else {
    headline = `📏 围度处于平稳期（腰围变化 ${waistDeltaCm > 0 ? `+${waistDeltaCm}` : waistDeltaCm} cm），建议每 2~4 周同条件晨起复测观察趋势。`;
  }

  return {
    waistDeltaCm,
    weightDeltaKg,
    bodyFatDeltaPercent,
    leanMassDeltaKg,
    headline
  };
}
