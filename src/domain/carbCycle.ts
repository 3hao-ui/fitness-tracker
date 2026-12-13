import type { CarbDayType, UserProfile } from '../types/models';

export const DEFAULT_TARGET_WATER_ML = 3000;

export interface EffectiveDailyTargets {
  carbDayType: CarbDayType;
  label: string;
  shortLabel: string;
  description: string;
  targetCalories: number;
  targetProteinG: number;
  targetCarbsG: number;
  targetFatG: number;
}

export interface CarbDayOption {
  id: CarbDayType;
  label: string;
  shortLabel: string;
  description: string;
}

export const CARB_DAY_OPTIONS: CarbDayOption[] = [
  {
    id: 'standard',
    label: '标准基准日',
    shortLabel: '标准日',
    description: '按个人档案基准热量与三大营养素执行，适合日常稳定推进。'
  },
  {
    id: 'high',
    label: '高碳日 · 练腿/练背充能',
    shortLabel: '🔥 高碳日',
    description: '碳水 +35%、脂肪 -25%，为大肌群高容量训练回补肌糖原与泵感。'
  },
  {
    id: 'medium',
    label: '中碳日 · 胸/肩/臂常规练',
    shortLabel: '⚡ 中碳日',
    description: '维持基准碳水与蛋白脂肪比例，兼顾常规训练表现与稳步控脂。'
  },
  {
    id: 'low',
    label: '低碳日 · 休息/刷脂日',
    shortLabel: '💧 低碳日',
    description: '碳水 -45%（保底50g）、蛋白 +8%、脂肪 +15%，保肌控饿加速燃脂。'
  }
];

const CARB_DAY_OPTION_MAP: Record<CarbDayType, CarbDayOption> = {
  standard: CARB_DAY_OPTIONS[0],
  high: CARB_DAY_OPTIONS[1],
  medium: CARB_DAY_OPTIONS[2],
  low: CARB_DAY_OPTIONS[3]
};

export function resolveEffectiveDailyTargets(
  profile: Pick<
    UserProfile,
    'targetCalories' | 'targetProteinG' | 'targetCarbsG' | 'targetFatG'
  >,
  carbDayType: CarbDayType = 'standard'
): EffectiveDailyTargets {
  const option = CARB_DAY_OPTION_MAP[carbDayType] ?? CARB_DAY_OPTION_MAP.standard;

  if (carbDayType === 'high') {
    const targetProteinG = profile.targetProteinG;
    const targetCarbsG = Math.round(profile.targetCarbsG * 1.35);
    const targetFatG = Math.max(25, Math.round(profile.targetFatG * 0.75));
    const targetCalories = targetProteinG * 4 + targetCarbsG * 4 + targetFatG * 9;

    return {
      carbDayType: 'high',
      label: option.label,
      shortLabel: option.shortLabel,
      description: option.description,
      targetCalories,
      targetProteinG,
      targetCarbsG,
      targetFatG
    };
  }

  if (carbDayType === 'low') {
    const targetProteinG = Math.round(profile.targetProteinG * 1.08);
    const targetCarbsG = Math.max(50, Math.round(profile.targetCarbsG * 0.55));
    const targetFatG = Math.round(profile.targetFatG * 1.15);
    const targetCalories = targetProteinG * 4 + targetCarbsG * 4 + targetFatG * 9;

    return {
      carbDayType: 'low',
      label: option.label,
      shortLabel: option.shortLabel,
      description: option.description,
      targetCalories,
      targetProteinG,
      targetCarbsG,
      targetFatG
    };
  }

  return {
    carbDayType: option.id,
    label: option.label,
    shortLabel: option.shortLabel,
    description: option.description,
    targetCalories: profile.targetCalories,
    targetProteinG: profile.targetProteinG,
    targetCarbsG: profile.targetCarbsG,
    targetFatG: profile.targetFatG
  };
}
