export interface PresetCardioWorkout {
  id: string;
  name: string;
  met: number;
  defaultMinutes: number;
  tag: string;
}

export const PRESET_CARDIO_WORKOUTS: PresetCardioWorkout[] = [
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
