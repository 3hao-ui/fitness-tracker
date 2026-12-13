import type { WorkoutTemplateExercise } from '../types/models';

export interface PresetCardioWorkout {
  id: string;
  name: string;
  met: number;
  defaultMinutes: number;
  tag: string;
}

export type CardioFilterCategory =
  | 'all'
  | 'prep_zone2'
  | 'run_hiit'
  | 'sports_outdoor'
  | 'recovery';

export const CARDIO_FILTER_OPTIONS: Array<{ id: CardioFilterCategory; label: string }> = [
  { id: 'all', label: '全部' },
  { id: 'prep_zone2', label: '🔥 备赛刷脂 & Zone 2' },
  { id: 'run_hiit', label: '🏃 跑步与高强度' },
  { id: 'sports_outdoor', label: '🏸 球类与户外' },
  { id: 'recovery', label: '🧘 低冲击与恢复' }
];

export function matchesCardioCategory(
  preset: PresetCardioWorkout,
  filter: CardioFilterCategory
): boolean {
  if (filter === 'all') return true;
  if (filter === 'prep_zone2') {
    return (
      preset.tag === '备赛刷脂' ||
      preset.tag === 'Zone 2' ||
      preset.id === 'cardio-brisk-walk' ||
      preset.id === 'cardio-elliptical' ||
      preset.id === 'cardio-stair-climber'
    );
  }
  if (filter === 'run_hiit') {
    return (
      preset.tag === '跑步' ||
      preset.tag === '高强度' ||
      preset.tag === '高效燃脂' ||
      preset.tag === '居家燃脂'
    );
  }
  if (filter === 'sports_outdoor') {
    return preset.tag === '球类' || preset.tag === '户外' || preset.tag === '骑行';
  }
  return (
    preset.tag === '低冲击' ||
    preset.tag === '恢复拉伸' ||
    preset.tag === '核心塑形' ||
    preset.tag === '全身有氧'
  );
}

export const PRESET_CARDIO_WORKOUTS: PresetCardioWorkout[] = [
  {
    id: 'cardio-incline-walk-12-3',
    name: '跑步机爬坡快走 (坡度10~12% · 4.5km/h)',
    met: 6.3,
    defaultMinutes: 40,
    tag: '备赛刷脂'
  },
  {
    id: 'cardio-incline-walk-moderate',
    name: '跑步机微坡快走 (坡度5~8% · 5km/h)',
    met: 5.3,
    defaultMinutes: 40,
    tag: '备赛刷脂'
  },
  {
    id: 'cardio-fasted-morning-walk',
    name: '晨起空腹有氧快走',
    met: 4.5,
    defaultMinutes: 45,
    tag: '备赛刷脂'
  },
  {
    id: 'cardio-stairmaster-prep',
    name: '备赛爬楼机 (中低速稳态)',
    met: 7.5,
    defaultMinutes: 30,
    tag: '备赛刷脂'
  },
  {
    id: 'cardio-stationary-bike-zone2',
    name: '健身房靠背/坐姿单车 (Zone 2)',
    met: 5.5,
    defaultMinutes: 40,
    tag: 'Zone 2'
  },
  { id: 'cardio-brisk-walk', name: '快走', met: 4.3, defaultMinutes: 45, tag: '低冲击' },
  { id: 'cardio-outdoor-jog', name: '户外慢跑 8km/h', met: 8.3, defaultMinutes: 30, tag: '跑步' },
  { id: 'cardio-fast-run', name: '快跑 10km/h', met: 9.8, defaultMinutes: 25, tag: '高强度' },
  { id: 'cardio-treadmill-jog', name: '跑步机慢跑', met: 7.8, defaultMinutes: 30, tag: '跑步' },
  { id: 'cardio-commute-cycling', name: '通勤骑行', met: 5.8, defaultMinutes: 40, tag: '骑行' },
  { id: 'cardio-spinning', name: '动感单车', met: 8.5, defaultMinutes: 45, tag: '高强度' },
  { id: 'cardio-jump-rope', name: '跳绳(中速)', met: 10.5, defaultMinutes: 15, tag: '高效燃脂' },
  { id: 'cardio-swimming', name: '自由泳/蛙泳', met: 7.5, defaultMinutes: 40, tag: '全身有氧' },
  { id: 'cardio-elliptical', name: '椭圆机', met: 5.5, defaultMinutes: 35, tag: '低冲击' },
  { id: 'cardio-stair-climber', name: '爬楼机/爬楼梯', met: 8.8, defaultMinutes: 25, tag: '高效燃脂' },
  { id: 'cardio-badminton', name: '羽毛球', met: 5.5, defaultMinutes: 60, tag: '球类' },
  { id: 'cardio-basketball', name: '篮球全场', met: 8.0, defaultMinutes: 60, tag: '球类' },
  { id: 'cardio-table-tennis', name: '乒乓球', met: 4.0, defaultMinutes: 45, tag: '球类' },
  { id: 'cardio-tennis', name: '网球', met: 7.3, defaultMinutes: 60, tag: '球类' },
  { id: 'cardio-hiit', name: 'HIIT燃脂操', met: 8.5, defaultMinutes: 20, tag: '高强度' },
  { id: 'cardio-yoga-stretch', name: '瑜伽拉伸', met: 2.8, defaultMinutes: 30, tag: '恢复拉伸' },
  { id: 'cardio-pilates', name: '普拉提', met: 3.5, defaultMinutes: 45, tag: '核心塑形' },
  { id: 'cardio-hiking', name: '徒步登山', met: 6.5, defaultMinutes: 90, tag: '户外' },
  { id: 'cardio-rowing-machine', name: '划船机', met: 7.0, defaultMinutes: 30, tag: '全身有氧' },
  { id: 'cardio-frisbee-soccer', name: '飞盘/足球', met: 7.5, defaultMinutes: 60, tag: '球类' },
  { id: 'cardio-aerobic-dance', name: '有氧跳操', met: 6.8, defaultMinutes: 30, tag: '居家燃脂' },
  { id: 'cardio-boxing-combat', name: '拳击/搏击操', met: 7.8, defaultMinutes: 45, tag: '高强度' }
];

export type MuscleGroup = '胸部' | '背部' | '腿臀' | '肩部' | '手臂' | '核心';

export const MUSCLE_GROUPS: MuscleGroup[] = ['胸部', '背部', '腿臀', '肩部', '手臂', '核心'];

export interface PresetStrengthExercise {
  id: string;
  name: string;
  muscleGroup: MuscleGroup;
  defaultWeightKg: number;
  defaultReps: number;
}

export const PRESET_STRENGTH_EXERCISES: PresetStrengthExercise[] = [
  // ===================== 胸部 (6) =====================
  {
    id: 'str-flat-barbell-bench',
    name: '平板杠铃卧推',
    muscleGroup: '胸部',
    defaultWeightKg: 60,
    defaultReps: 8
  },
  {
    id: 'str-incline-dumbbell-press',
    name: '上斜哑铃卧推',
    muscleGroup: '胸部',
    defaultWeightKg: 20,
    defaultReps: 10
  },
  {
    id: 'str-machine-chest-press',
    name: '器械坐姿推胸',
    muscleGroup: '胸部',
    defaultWeightKg: 45,
    defaultReps: 12
  },
  {
    id: 'str-pec-deck-fly',
    name: '蝴蝶机夹胸',
    muscleGroup: '胸部',
    defaultWeightKg: 35,
    defaultReps: 12
  },
  {
    id: 'str-parallel-bar-dips',
    name: '双杠臂屈伸',
    muscleGroup: '胸部',
    defaultWeightKg: 0,
    defaultReps: 10
  },
  {
    id: 'str-push-ups',
    name: '标准俯卧撑',
    muscleGroup: '胸部',
    defaultWeightKg: 0,
    defaultReps: 15
  },

  // ===================== 背部 (6) =====================
  {
    id: 'str-pull-ups',
    name: '引体向上',
    muscleGroup: '背部',
    defaultWeightKg: 0,
    defaultReps: 8
  },
  {
    id: 'str-lat-pulldown',
    name: '高位下拉',
    muscleGroup: '背部',
    defaultWeightKg: 45,
    defaultReps: 10
  },
  {
    id: 'str-barbell-row',
    name: '俯身杠铃划船',
    muscleGroup: '背部',
    defaultWeightKg: 50,
    defaultReps: 10
  },
  {
    id: 'str-seated-cable-row',
    name: '坐姿绳索划船',
    muscleGroup: '背部',
    defaultWeightKg: 45,
    defaultReps: 12
  },
  {
    id: 'str-single-arm-dumbbell-row',
    name: '单臂哑铃划船',
    muscleGroup: '背部',
    defaultWeightKg: 20,
    defaultReps: 10
  },
  {
    id: 'str-conventional-deadlift',
    name: '传统硬拉',
    muscleGroup: '背部',
    defaultWeightKg: 80,
    defaultReps: 6
  },

  // ===================== 腿臀 (6) =====================
  {
    id: 'str-barbell-squat',
    name: '杠铃深蹲',
    muscleGroup: '腿臀',
    defaultWeightKg: 70,
    defaultReps: 8
  },
  {
    id: 'str-romanian-deadlift',
    name: '罗马尼亚硬拉',
    muscleGroup: '腿臀',
    defaultWeightKg: 60,
    defaultReps: 10
  },
  {
    id: 'str-leg-press',
    name: '倒蹬机腿举',
    muscleGroup: '腿臀',
    defaultWeightKg: 100,
    defaultReps: 12
  },
  {
    id: 'str-bulgarian-split-squat',
    name: '保加利亚分腿蹲',
    muscleGroup: '腿臀',
    defaultWeightKg: 15,
    defaultReps: 10
  },
  {
    id: 'str-barbell-hip-thrust',
    name: '杠铃臀推',
    muscleGroup: '腿臀',
    defaultWeightKg: 60,
    defaultReps: 12
  },
  {
    id: 'str-leg-extension',
    name: '坐姿腿屈伸',
    muscleGroup: '腿臀',
    defaultWeightKg: 40,
    defaultReps: 12
  },
  {
    id: 'str-lying-leg-curl',
    name: '俯卧腿弯举',
    muscleGroup: '腿臀',
    defaultWeightKg: 35,
    defaultReps: 12
  },
  {
    id: 'str-standing-calf-raise',
    name: '站姿器械提踵',
    muscleGroup: '腿臀',
    defaultWeightKg: 50,
    defaultReps: 15
  },

  // ===================== 肩部 (5) =====================
  {
    id: 'str-seated-dumbbell-shoulder-press',
    name: '坐姿哑铃推举',
    muscleGroup: '肩部',
    defaultWeightKg: 15,
    defaultReps: 10
  },
  {
    id: 'str-standing-overhead-press',
    name: '站姿杠铃推举',
    muscleGroup: '肩部',
    defaultWeightKg: 35,
    defaultReps: 8
  },
  {
    id: 'str-dumbbell-lateral-raise',
    name: '哑铃侧平举',
    muscleGroup: '肩部',
    defaultWeightKg: 8,
    defaultReps: 15
  },
  {
    id: 'str-cable-face-pull',
    name: '绳索面拉',
    muscleGroup: '肩部',
    defaultWeightKg: 20,
    defaultReps: 15
  },
  {
    id: 'str-rear-delt-fly',
    name: '俯身哑铃反向飞鸟',
    muscleGroup: '肩部',
    defaultWeightKg: 6,
    defaultReps: 15
  },

  // ===================== 手臂 (5) =====================
  {
    id: 'str-barbell-bicep-curl',
    name: '杠铃二头弯举',
    muscleGroup: '手臂',
    defaultWeightKg: 25,
    defaultReps: 10
  },
  {
    id: 'str-dumbbell-bicep-curl',
    name: '哑铃交替弯举',
    muscleGroup: '手臂',
    defaultWeightKg: 12,
    defaultReps: 12
  },
  {
    id: 'str-hammer-curl',
    name: '锤式哑铃弯举',
    muscleGroup: '手臂',
    defaultWeightKg: 12,
    defaultReps: 12
  },
  {
    id: 'str-cable-tricep-pushdown',
    name: '绳索三头下压',
    muscleGroup: '手臂',
    defaultWeightKg: 25,
    defaultReps: 12
  },
  {
    id: 'str-skull-crusher',
    name: '仰卧杠铃臂屈伸',
    muscleGroup: '手臂',
    defaultWeightKg: 20,
    defaultReps: 10
  },
  {
    id: 'str-overhead-cable-tricep',
    name: '绳索过顶三头臂屈伸',
    muscleGroup: '手臂',
    defaultWeightKg: 20,
    defaultReps: 12
  },

  // ===================== 核心 (5) =====================
  {
    id: 'str-crunch',
    name: '卷腹',
    muscleGroup: '核心',
    defaultWeightKg: 0,
    defaultReps: 20
  },
  {
    id: 'str-hanging-leg-raise',
    name: '悬垂举腿',
    muscleGroup: '核心',
    defaultWeightKg: 0,
    defaultReps: 12
  },
  {
    id: 'str-ab-wheel-rollout',
    name: '健腹轮',
    muscleGroup: '核心',
    defaultWeightKg: 0,
    defaultReps: 12
  },
  {
    id: 'str-cable-crunch',
    name: '绳索跪姿卷腹',
    muscleGroup: '核心',
    defaultWeightKg: 25,
    defaultReps: 15
  },
  {
    id: 'str-russian-twist',
    name: '俄罗斯转体',
    muscleGroup: '核心',
    defaultWeightKg: 10,
    defaultReps: 20
  }
];

export type WorkoutSplitSystem = '推拉腿 PPL' | '上下肢分化' | '五分化';

export interface PresetWorkoutSplitTemplate {
  id: string;
  name: string;
  splitTag: WorkoutSplitSystem;
  defaultDurationMinutes: number;
  exercises: WorkoutTemplateExercise[];
}

export const PRESET_WORKOUT_TEMPLATES: PresetWorkoutSplitTemplate[] = [
  {
    id: 'tpl-ppl-push',
    name: '推日 · 胸/肩前中束/三头',
    splitTag: '推拉腿 PPL',
    defaultDurationMinutes: 55,
    exercises: [
      {
        name: '平板杠铃卧推',
        muscleGroup: '胸部',
        defaultSets: 4,
        defaultWeightKg: 60,
        defaultReps: 8,
        restSeconds: 120
      },
      {
        name: '上斜哑铃卧推',
        muscleGroup: '胸部',
        defaultSets: 3,
        defaultWeightKg: 20,
        defaultReps: 10,
        restSeconds: 90
      },
      {
        name: '坐姿哑铃推举',
        muscleGroup: '肩部',
        defaultSets: 3,
        defaultWeightKg: 15,
        defaultReps: 10,
        restSeconds: 90
      },
      {
        name: '哑铃侧平举',
        muscleGroup: '肩部',
        defaultSets: 4,
        defaultWeightKg: 8,
        defaultReps: 15,
        restSeconds: 60
      },
      {
        name: '绳索三头下压',
        muscleGroup: '手臂',
        defaultSets: 3,
        defaultWeightKg: 25,
        defaultReps: 12,
        restSeconds: 60
      }
    ]
  },
  {
    id: 'tpl-ppl-pull',
    name: '拉日 · 背宽/背厚/后束/二头',
    splitTag: '推拉腿 PPL',
    defaultDurationMinutes: 55,
    exercises: [
      {
        name: '高位下拉',
        muscleGroup: '背部',
        defaultSets: 4,
        defaultWeightKg: 45,
        defaultReps: 10,
        restSeconds: 90
      },
      {
        name: '俯身杠铃划船',
        muscleGroup: '背部',
        defaultSets: 4,
        defaultWeightKg: 50,
        defaultReps: 10,
        restSeconds: 120
      },
      {
        name: '坐姿绳索划船',
        muscleGroup: '背部',
        defaultSets: 3,
        defaultWeightKg: 45,
        defaultReps: 12,
        restSeconds: 90
      },
      {
        name: '绳索面拉',
        muscleGroup: '肩部',
        defaultSets: 4,
        defaultWeightKg: 20,
        defaultReps: 15,
        restSeconds: 60
      },
      {
        name: '哑铃交替弯举',
        muscleGroup: '手臂',
        defaultSets: 3,
        defaultWeightKg: 12,
        defaultReps: 12,
        restSeconds: 60
      }
    ]
  },
  {
    id: 'tpl-ppl-legs',
    name: '腿臀日 · 股四/腘绳/臀/核心',
    splitTag: '推拉腿 PPL',
    defaultDurationMinutes: 60,
    exercises: [
      {
        name: '杠铃深蹲',
        muscleGroup: '腿臀',
        defaultSets: 4,
        defaultWeightKg: 70,
        defaultReps: 8,
        restSeconds: 180
      },
      {
        name: '罗马尼亚硬拉',
        muscleGroup: '腿臀',
        defaultSets: 4,
        defaultWeightKg: 60,
        defaultReps: 10,
        restSeconds: 120
      },
      {
        name: '倒蹬机腿举',
        muscleGroup: '腿臀',
        defaultSets: 3,
        defaultWeightKg: 100,
        defaultReps: 12,
        restSeconds: 120
      },
      {
        name: '俯卧腿弯举',
        muscleGroup: '腿臀',
        defaultSets: 3,
        defaultWeightKg: 35,
        defaultReps: 12,
        restSeconds: 60
      },
      {
        name: '悬垂举腿',
        muscleGroup: '核心',
        defaultSets: 3,
        defaultWeightKg: 0,
        defaultReps: 12,
        restSeconds: 60
      }
    ]
  },
  {
    id: 'tpl-ul-upper',
    name: '上肢综合日 · 胸背拮抗+肩臂',
    splitTag: '上下肢分化',
    defaultDurationMinutes: 60,
    exercises: [
      {
        name: '平板杠铃卧推',
        muscleGroup: '胸部',
        defaultSets: 4,
        defaultWeightKg: 60,
        defaultReps: 8,
        restSeconds: 120
      },
      {
        name: '高位下拉',
        muscleGroup: '背部',
        defaultSets: 4,
        defaultWeightKg: 45,
        defaultReps: 10,
        restSeconds: 90
      },
      {
        name: '上斜哑铃卧推',
        muscleGroup: '胸部',
        defaultSets: 3,
        defaultWeightKg: 20,
        defaultReps: 10,
        restSeconds: 90
      },
      {
        name: '坐姿绳索划船',
        muscleGroup: '背部',
        defaultSets: 3,
        defaultWeightKg: 45,
        defaultReps: 12,
        restSeconds: 90
      },
      {
        name: '哑铃侧平举',
        muscleGroup: '肩部',
        defaultSets: 3,
        defaultWeightKg: 8,
        defaultReps: 15,
        restSeconds: 60
      }
    ]
  },
  {
    id: 'tpl-ul-lower',
    name: '下肢综合日 · 深蹲硬拉+单腿臀腿',
    splitTag: '上下肢分化',
    defaultDurationMinutes: 60,
    exercises: [
      {
        name: '杠铃深蹲',
        muscleGroup: '腿臀',
        defaultSets: 4,
        defaultWeightKg: 70,
        defaultReps: 8,
        restSeconds: 180
      },
      {
        name: '罗马尼亚硬拉',
        muscleGroup: '腿臀',
        defaultSets: 3,
        defaultWeightKg: 60,
        defaultReps: 10,
        restSeconds: 120
      },
      {
        name: '保加利亚分腿蹲',
        muscleGroup: '腿臀',
        defaultSets: 3,
        defaultWeightKg: 15,
        defaultReps: 10,
        restSeconds: 90
      },
      {
        name: '杠铃臀推',
        muscleGroup: '腿臀',
        defaultSets: 3,
        defaultWeightKg: 60,
        defaultReps: 12,
        restSeconds: 90
      },
      {
        name: '绳索跪姿卷腹',
        muscleGroup: '核心',
        defaultSets: 3,
        defaultWeightKg: 25,
        defaultReps: 15,
        restSeconds: 60
      }
    ]
  },
  {
    id: 'tpl-bro-chest',
    name: '五分化 · 国际练胸日',
    splitTag: '五分化',
    defaultDurationMinutes: 50,
    exercises: [
      {
        name: '平板杠铃卧推',
        muscleGroup: '胸部',
        defaultSets: 4,
        defaultWeightKg: 60,
        defaultReps: 8,
        restSeconds: 120
      },
      {
        name: '上斜哑铃卧推',
        muscleGroup: '胸部',
        defaultSets: 4,
        defaultWeightKg: 20,
        defaultReps: 10,
        restSeconds: 90
      },
      {
        name: '器械坐姿推胸',
        muscleGroup: '胸部',
        defaultSets: 3,
        defaultWeightKg: 45,
        defaultReps: 12,
        restSeconds: 90
      },
      {
        name: '蝴蝶机夹胸',
        muscleGroup: '胸部',
        defaultSets: 4,
        defaultWeightKg: 35,
        defaultReps: 12,
        restSeconds: 60
      }
    ]
  },
  {
    id: 'tpl-bro-back',
    name: '五分化 · 王牌练背日',
    splitTag: '五分化',
    defaultDurationMinutes: 55,
    exercises: [
      {
        name: '引体向上',
        muscleGroup: '背部',
        defaultSets: 4,
        defaultWeightKg: 0,
        defaultReps: 8,
        restSeconds: 120
      },
      {
        name: '俯身杠铃划船',
        muscleGroup: '背部',
        defaultSets: 4,
        defaultWeightKg: 50,
        defaultReps: 10,
        restSeconds: 120
      },
      {
        name: '高位下拉',
        muscleGroup: '背部',
        defaultSets: 3,
        defaultWeightKg: 45,
        defaultReps: 10,
        restSeconds: 90
      },
      {
        name: '单臂哑铃划船',
        muscleGroup: '背部',
        defaultSets: 3,
        defaultWeightKg: 20,
        defaultReps: 10,
        restSeconds: 90
      }
    ]
  },
  {
    id: 'tpl-bro-shoulder-arm',
    name: '五分化 · 3D肩与手臂泵感日',
    splitTag: '五分化',
    defaultDurationMinutes: 50,
    exercises: [
      {
        name: '坐姿哑铃推举',
        muscleGroup: '肩部',
        defaultSets: 4,
        defaultWeightKg: 15,
        defaultReps: 10,
        restSeconds: 90
      },
      {
        name: '哑铃侧平举',
        muscleGroup: '肩部',
        defaultSets: 5,
        defaultWeightKg: 8,
        defaultReps: 15,
        restSeconds: 60
      },
      {
        name: '俯身哑铃反向飞鸟',
        muscleGroup: '肩部',
        defaultSets: 4,
        defaultWeightKg: 6,
        defaultReps: 15,
        restSeconds: 60
      },
      {
        name: '杠铃二头弯举',
        muscleGroup: '手臂',
        defaultSets: 3,
        defaultWeightKg: 25,
        defaultReps: 10,
        restSeconds: 60
      },
      {
        name: '绳索过顶三头臂屈伸',
        muscleGroup: '手臂',
        defaultSets: 3,
        defaultWeightKg: 20,
        defaultReps: 12,
        restSeconds: 60
      }
    ]
  }
];
