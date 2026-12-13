import type {
  FitnessPhasePlan,
  FitnessPhaseType,
  Gender,
  GoalType,
  UserProfile
} from '../types/models';
import { parseLocalDateStr, shiftDateStr } from '../utils/date';

const MS_PER_DAY = 86_400_000;

function roundOne(val: number): number {
  return Math.round(val * 10) / 10;
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

export interface PhaseTypeMetadata {
  label: string;
  shortBadge: string;
  mappedGoalType: GoalType;
  defaultWeeks: number;
  description: string;
}

export const PHASE_TYPE_META: Record<FitnessPhaseType, PhaseTypeMetadata> = {
  cut: {
    label: '腹肌刷脂期',
    shortBadge: '🔥 刷脂期',
    mappedGoalType: 'fat_loss',
    defaultWeeks: 12,
    description: '每周稳步降重 0.5%~0.8%，最大程度保留瘦体重并雕刻腹肌线条'
  },
  lean_bulk: {
    label: '干净增肌期',
    shortBadge: '💪 增肌期',
    mappedGoalType: 'muscle_gain',
    defaultWeeks: 16,
    description: '微盈余慢增重（0.2%~0.4%/周），专注渐进超负荷与高质量瘦体重增长'
  },
  maintain: {
    label: '维持巩固期',
    shortBadge: '🛡️ 维持期',
    mappedGoalType: 'maintain',
    defaultWeeks: 3,
    description: '恢复瘦素与日常代谢（Diet Break），稳固已获得肌肉或新体脂设定点'
  }
};

export function buildDefaultPhasePreset(params: {
  profile: UserProfile;
  type: FitnessPhaseType;
  currentDate: string;
  currentWeightKg?: number;
  currentBodyFatPercent?: number;
}): FitnessPhasePlan {
  const { profile, type, currentDate, currentBodyFatPercent } = params;
  const startWeightKg = roundOne(params.currentWeightKg ?? profile.weightKg);
  const meta = PHASE_TYPE_META[type];
  const durationWeeks = meta.defaultWeeks;

  if (type === 'cut') {
    const absTargetBf = profile.gender === 'female' ? 18.5 : 12;
    const defaultTargetWeight = roundOne(startWeightKg * (1 - 0.0055 * durationWeeks));
    let targetWeightKg = defaultTargetWeight;

    if (
      currentBodyFatPercent !== undefined &&
      Number.isFinite(currentBodyFatPercent) &&
      currentBodyFatPercent > absTargetBf + 0.5
    ) {
      const leanMassKg = startWeightKg * (1 - currentBodyFatPercent / 100);
      const bfTargetWeight = leanMassKg / (1 - absTargetBf / 100);
      const maxSafeLossKg = startWeightKg * 0.008 * durationWeeks;
      const minSafeWeight = startWeightKg - maxSafeLossKg;
      targetWeightKg = roundOne(Math.max(minSafeWeight, Math.min(startWeightKg - 0.5, bfTargetWeight)));
    }

    return {
      type: 'cut',
      title: `${durationWeeks}周腹肌刷脂期`,
      startDate: currentDate,
      durationWeeks,
      startWeightKg,
      targetWeightKg: Math.max(35, targetWeightKg),
      startBodyFatPercent:
        currentBodyFatPercent !== undefined ? roundOne(currentBodyFatPercent) : undefined,
      targetBodyFatPercent: absTargetBf
    };
  }

  if (type === 'lean_bulk') {
    const targetWeightKg = roundOne(startWeightKg * (1 + 0.0025 * durationWeeks));
    return {
      type: 'lean_bulk',
      title: `${durationWeeks}周干净增肌期`,
      startDate: currentDate,
      durationWeeks,
      startWeightKg,
      targetWeightKg,
      startBodyFatPercent:
        currentBodyFatPercent !== undefined ? roundOne(currentBodyFatPercent) : undefined,
      targetBodyFatPercent: profile.gender === 'female' ? 24 : 16
    };
  }

  return {
    type: 'maintain',
    title: `${durationWeeks}周代谢维持巩固期`,
    startDate: currentDate,
    durationWeeks,
    startWeightKg,
    targetWeightKg: startWeightKg,
    startBodyFatPercent:
      currentBodyFatPercent !== undefined ? roundOne(currentBodyFatPercent) : undefined,
    targetBodyFatPercent:
      currentBodyFatPercent !== undefined ? roundOne(currentBodyFatPercent) : undefined
  };
}

export interface PhaseProgressEvaluation {
  elapsedDays: number;
  totalDays: number;
  plannedEndDate: string;
  currentWeek: number;
  remainingWeeks: number;
  timeProgressPercent: number;
  weightDeltaSoFarKg: number;
  totalTargetDeltaKg: number;
  goalProgressPercent: number;
  bodyFatProgressPercent: number | null;
  isWithinMaintainBand: boolean;
  etaWeeks: number | null;
  shouldTransitionToMaintain: boolean;
  transitionTip: string | null;
}

export function evaluatePhaseProgress(params: {
  phase: FitnessPhasePlan;
  currentDate: string;
  currentTrendWeightKg: number;
  currentBodyFatPercent?: number;
  weeklyChangeKg?: number | null;
  gender?: Gender;
}): PhaseProgressEvaluation {
  const {
    phase,
    currentDate,
    currentTrendWeightKg,
    currentBodyFatPercent,
    weeklyChangeKg,
    gender = 'male'
  } = params;

  const safeWeeks = clamp(Math.round(phase.durationWeeks || 12), 2, 52);
  const totalDays = safeWeeks * 7;
  const startMs = parseLocalDateStr(phase.startDate).getTime();
  const currentMs = parseLocalDateStr(currentDate).getTime();
  const elapsedDays = Math.max(0, Math.round((currentMs - startMs) / MS_PER_DAY));
  const plannedEndDate = shiftDateStr(phase.startDate, totalDays);
  const currentWeek = Math.max(1, Math.floor(elapsedDays / 7) + 1);
  const remainingWeeks = Math.max(0, roundOne((totalDays - elapsedDays) / 7));
  const timeProgressPercent = clamp(Math.round((elapsedDays / Math.max(1, totalDays)) * 100), 0, 100);

  const weightDeltaSoFarKg = roundOne(currentTrendWeightKg - phase.startWeightKg);
  const totalTargetDeltaKg = roundOne(phase.targetWeightKg - phase.startWeightKg);
  const isWithinMaintainBand = Math.abs(weightDeltaSoFarKg) <= 1.2;

  let goalProgressPercent = timeProgressPercent;
  if (phase.type === 'cut') {
    const plannedLoss = Math.max(0.5, phase.startWeightKg - phase.targetWeightKg);
    const actualLoss = phase.startWeightKg - currentTrendWeightKg;
    goalProgressPercent = clamp(Math.round((actualLoss / plannedLoss) * 100), 0, 100);
  } else if (phase.type === 'lean_bulk') {
    const plannedGain = Math.max(0.5, phase.targetWeightKg - phase.startWeightKg);
    const actualGain = currentTrendWeightKg - phase.startWeightKg;
    goalProgressPercent = clamp(Math.round((actualGain / plannedGain) * 100), 0, 100);
  }

  let bodyFatProgressPercent: number | null = null;
  if (
    phase.startBodyFatPercent !== undefined &&
    phase.targetBodyFatPercent !== undefined &&
    currentBodyFatPercent !== undefined &&
    Math.abs(phase.startBodyFatPercent - phase.targetBodyFatPercent) >= 0.5
  ) {
    const plannedBfDelta = phase.targetBodyFatPercent - phase.startBodyFatPercent;
    const actualBfDelta = currentBodyFatPercent - phase.startBodyFatPercent;
    bodyFatProgressPercent = clamp(Math.round((actualBfDelta / plannedBfDelta) * 100), 0, 100);
  }

  let etaWeeks: number | null = null;
  if (
    weeklyChangeKg !== undefined &&
    weeklyChangeKg !== null &&
    Number.isFinite(weeklyChangeKg)
  ) {
    if (phase.type === 'cut') {
      const remainingToLose = currentTrendWeightKg - phase.targetWeightKg;
      if (remainingToLose <= 0) {
        etaWeeks = 0;
      } else if (weeklyChangeKg < -0.05) {
        etaWeeks = Math.min(99, roundOne(remainingToLose / Math.abs(weeklyChangeKg)));
      }
    } else if (phase.type === 'lean_bulk') {
      const remainingToGain = phase.targetWeightKg - currentTrendWeightKg;
      if (remainingToGain <= 0) {
        etaWeeks = 0;
      } else if (weeklyChangeKg > 0.05) {
        etaWeeks = Math.min(99, roundOne(remainingToGain / weeklyChangeKg));
      }
    }
  }

  let shouldTransitionToMaintain = false;
  let transitionTip: string | null = null;

  if (phase.type === 'cut') {
    if (goalProgressPercent >= 100) {
      shouldTransitionToMaintain = true;
      transitionTip =
        '🎉 已达成刷脂目标！强烈建议立即切入「2~3 周维持巩固期」，逐步拉高碳水至维持热量，稳固瘦素与甲状腺代谢，防止腹肌反弹。';
    } else if (elapsedDays >= 84 || currentWeek > safeWeeks) {
      shouldTransitionToMaintain = true;
      transitionTip =
        '🛡️ 连续热量缺口已满 12 周或超出原定周期！为避免代谢适应加剧与皮质醇偏高，建议先切入「2~3 周维持巩固期（Diet Break）」回满糖原再视体脂开启下一轮。';
    }
  } else if (phase.type === 'lean_bulk') {
    const bulkBfCeiling = gender === 'female' ? 26 : 17.5;
    if (currentBodyFatPercent !== undefined && currentBodyFatPercent >= bulkBfCeiling) {
      shouldTransitionToMaintain = true;
      transitionTip = `⚖️ 当前体脂已达 ${roundOne(currentBodyFatPercent)}%（接近增肌控脂警戒线 ${bulkBfCeiling}%），建议切入「3 周维持巩固期」锁住新长肌肉，或安排 4~6 周迷你刷脂（Mini-Cut）。`;
    } else if (goalProgressPercent >= 100 || currentWeek > safeWeeks) {
      shouldTransitionToMaintain = true;
      transitionTip =
        '💪 本轮干净增肌周期已圆满收官！建议先安排「3 周维持巩固期」让新合成肌纤维与神经力量稳固，再决定开启腹肌刷脂期。';
    }
  } else if (phase.type === 'maintain') {
    if (elapsedDays >= totalDays) {
      transitionTip =
        '✅ 代谢维持巩固期已完成！你的瘦素、糖原与训练状态已重启，现在可以开启新一轮「干净增肌期」或「腹肌刷脂期」。';
    }
  }

  return {
    elapsedDays,
    totalDays,
    plannedEndDate,
    currentWeek,
    remainingWeeks,
    timeProgressPercent,
    weightDeltaSoFarKg,
    totalTargetDeltaKg,
    goalProgressPercent,
    bodyFatProgressPercent,
    isWithinMaintainBand,
    etaWeeks,
    shouldTransitionToMaintain,
    transitionTip
  };
}
