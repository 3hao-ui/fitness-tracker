import type { DailyStatusLog, StrengthSet, UserProfile } from '../types/models';

export interface RecoveryGuidance {
  sleepAlert: string | null;
  suggestRefeed: boolean;
  refeedReason: string | null;
  suggestDeload: boolean;
}

export function evaluateRecoveryAndRefeed(params: {
  profile: Pick<UserProfile, 'goalType'>;
  todayStatus: DailyStatusLog | undefined;
  recentStatuses: DailyStatusLog[];
  weeklyWeightRatePercent?: number | null;
}): RecoveryGuidance {
  const { profile, todayStatus, recentStatuses, weeklyWeightRatePercent = null } = params;

  const sleepHours = todayStatus?.sleepHours;
  const readiness = todayStatus?.readiness;

  let sleepAlert: string | null = null;
  if (typeof sleepHours === 'number' && Number.isFinite(sleepHours) && sleepHours > 0 && sleepHours < 6.5) {
    sleepAlert =
      profile.goalType === 'fat_loss'
        ? '⚠️ 昨晚睡眠不足 6.5h（Nedeltcheva 临床研究：缺觉减脂时瘦体重流失占比大幅上升）：今日务必吃满蛋白质，力量训练留 2 次余力（RIR 2），勿死磕力竭'
        : '💤 昨晚睡眠不足 6.5h：中枢神经与肌糖原恢复受限，今日训练建议放宽到 RIR 2~3，避免盲目冲大重量 PR';
  }

  const recentLast5 = recentStatuses
    .filter((s) => s.deletedAt === null)
    .slice(-5);
  const lowCarbDaysCount = recentLast5.filter((s) => s.carbDayType === 'low').length;
  const fatiguedDaysCount = recentLast5.filter((s) => s.readiness === 'fatigued').length;

  let suggestRefeed = false;
  let refeedReason: string | null = null;

  if (profile.goalType === 'fat_loss' && todayStatus?.carbDayType !== 'high') {
    if (weeklyWeightRatePercent !== null && weeklyWeightRatePercent < -1.0) {
      suggestRefeed = true;
      refeedReason =
        '近一周趋势掉秤快于 1.0%/周（保肌预警）：建议今日开启「科学碳水回填日 Refeed」（Bill Campbell 研究：用纯净碳水拉回维持热量并控低脂肪，保护干瘦体重与训练泵感）';
    } else if (lowCarbDaysCount >= 3) {
      suggestRefeed = true;
      refeedReason =
        `近 5 天已连续执行 ${lowCarbDaysCount} 天低碳日：建议今日切为高碳回填日（Refeed），回补肌糖原与瘦素水平、缓解饮食疲劳`;
    } else if (readiness === 'fatigued') {
      suggestRefeed = true;
      refeedReason =
        '今日体感疲劳酸痛且处于减脂期：可考虑切为高碳回填日（优先补纯净碳水、控脂肪）加速中枢与肌肉恢复';
    }
  }

  const suggestDeload =
    readiness === 'fatigued' && (fatiguedDaysCount >= 2 || (typeof sleepHours === 'number' && sleepHours < 6.5));

  return {
    sleepAlert,
    suggestRefeed,
    refeedReason,
    suggestDeload
  };
}

/**
 * Coleman, Israetel & Schoenfeld (PeerJ 2024) Active Deload:
 * Preserve 100% of working load (weightKg) to maintain neuromuscular strength adaptations,
 * while cutting working set volume by ~45% and setting RIR to 3 to clear accumulated fatigue.
 */
export function applyActiveDeloadToExercises<T extends { sets: StrengthSet[] }>(
  exercises: T[]
): T[] {
  return exercises.map((ex) => {
    const warmups = ex.sets.filter((s) => s.setType === 'warmup');
    const workings = ex.sets.filter((s) => s.setType !== 'warmup');

    if (workings.length === 0) {
      return { ...ex, sets: warmups.map((s) => ({ ...s })) };
    }

    const deloadWorkingCount = Math.max(1, Math.round(workings.length * 0.55));
    const reducedWorkings: StrengthSet[] = workings
      .slice(0, deloadWorkingCount)
      .map((s) => ({
        ...s,
        setType: 'working' as const,
        rir: 3,
        completed: false
      }));

    return {
      ...ex,
      sets: [...warmups.map((s) => ({ ...s, completed: false })), ...reducedWorkings]
    };
  });
}
