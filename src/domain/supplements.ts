import type { DailyStatusLog } from '../types/models';
import { shiftDateStr } from '../utils/date';

export const DEFAULT_CUSTOM_SUPPLEMENTS = [
  '乳清蛋白粉',
  '鱼油 Omega-3',
  '维生素 D3'
];

export interface CaffeineGuidance {
  weightKg: number;
  minMg: number;
  maxMg: number;
  ceilingMg: number;
  americanoCupsRange: string;
  isLateForSleep: boolean;
  sleepCutoffNote: string | null;
}

export interface CreatineSaturationStatus {
  takenToday: boolean;
  takenDaysLast28: number;
  streakDays: number;
  saturationPercent: number;
  phaseTip: string;
}

/**
 * ISSN Position Stand on Caffeine & Exercise Performance (Guest et al., 2021):
 * Ergogenic sweet spot is 3~6 mg/kg 45~60 min pre-workout; >9 mg/kg adds side effects with no extra gain.
 * Half-life ~5h -> avoid high caffeine after 16:00 to protect deep sleep & muscle retention.
 */
export function calculateCaffeineGuidance(
  weightKg: number,
  currentHour: number = new Date().getHours()
): CaffeineGuidance {
  const safeWeight = Number.isFinite(weightKg) && weightKg > 25 ? weightKg : 70;
  const minMg = Math.round(safeWeight * 3);
  const maxMg = Math.round(safeWeight * 6);
  const ceilingMg = Math.round(safeWeight * 9);
  const minCups = (minMg / 150).toFixed(1);
  const maxCups = (maxMg / 150).toFixed(1);
  const isLateForSleep = currentHour >= 16;

  return {
    weightKg: safeWeight,
    minMg,
    maxMg,
    ceilingMg,
    americanoCupsRange: `${minCups}~${maxCups} 杯中杯冰美式`,
    isLateForSleep,
    sleepCutoffNote: isLateForSleep
      ? '🌙 已过 16:00（咖啡因半衰期约 5h）：晚训建议改用无咖啡因泵感或 0.5g 海盐+快碳，避免毁掉深睡导致掉肌'
      : null
  };
}

/**
 * ISSN Position Stand on Creatine Supplementation (Kreider et al., 2017):
 * Consistent 3~5 g/day reaches full intramuscular PCr saturation in ~21~28 days.
 */
export function calculateCreatineSaturation(
  recentStatuses: DailyStatusLog[],
  selectedDate: string
): CreatineSaturationStatus {
  const minDate = shiftDateStr(selectedDate, -27);
  const takenDates = new Set<string>();

  for (const row of recentStatuses) {
    if (row.deletedAt !== null) continue;
    if (row.date >= minDate && row.date <= selectedDate && row.creatineTaken) {
      takenDates.add(row.date);
    }
  }

  const takenToday = takenDates.has(selectedDate);
  const takenDaysLast28 = takenDates.size;
  const saturationPercent = Math.min(100, Math.round((takenDaysLast28 / 21) * 100));

  // Count consecutive streak ending at selectedDate (or yesterday if today not yet checked)
  let streakDays = 0;
  let cursor = takenToday ? selectedDate : shiftDateStr(selectedDate, -1);
  while (takenDates.has(cursor) && streakDays < 28) {
    streakDays += 1;
    cursor = shiftDateStr(cursor, -1);
  }

  let phaseTip: string;
  if (takenDaysLast28 === 0) {
    phaseTip =
      '每日 3~5g 一水肌酸（ISSN A级循证）：约连续 21 天达肌肉饱和，初期肌内锁水 0.8~1.5kg 属肌肉饱满好现象，并非长脂';
  } else if (saturationPercent < 35) {
    phaseTip =
      '💧 肌酸储水充盈初期：肌肉细胞内多锁 0.8~1.5kg 水分让肌腹更饱满，体重微涨属于好现象而非长脂肪';
  } else if (saturationPercent < 100) {
    phaseTip =
      '⚡ 肌肉磷酸肌酸（PCr）稳步累积中，大重量组间恢复与极限次数会逐步提升';
  } else {
    phaseTip =
      '🔥 肌肉磷酸肌酸池已达满饱和状态，继续每日 3~5g 稳定维持即可（任何时间随餐服用皆可）';
  }

  return {
    takenToday,
    takenDaysLast28,
    streakDays,
    saturationPercent,
    phaseTip
  };
}
