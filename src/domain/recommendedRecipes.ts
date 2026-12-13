import type { MealSubItem, WorkoutTimingTag } from '../types/models';
import { PRESET_FOODS, scalePresetFoodByGrams, type PresetFoodItem } from './presetFoods';

export type RecipeStyle = 'home_tasty' | 'ifbb_pro';
export type RecipeStyleFilter = 'all' | RecipeStyle;
export type RecipeExcludeTag = 'seafood' | 'beef_lamb' | 'supplement';
export type RecipeDietTag = RecipeExcludeTag | 'poultry_egg' | 'pork' | 'dairy_oat';

export type RecipeScenario =
  | 'all'
  | 'pre_workout'
  | 'post_workout'
  | 'low_carb_cut'
  | 'monster_mash'
  | 'quick_breakfast';

export interface RecipeScenarioOption {
  id: RecipeScenario;
  label: string;
  icon: string;
  tag: string;
}

export const RECIPE_SCENARIO_OPTIONS: RecipeScenarioOption[] = [
  { id: 'all', label: '全部场景', icon: '🎯', tag: '智能匹配' },
  { id: 'pre_workout', label: '练前充能', icon: '⚡', tag: '稳糖泵感' },
  { id: 'post_workout', label: '练后黄金窗', icon: '🔥', tag: '极低脂快吸' },
  { id: 'low_carb_cut', label: '低碳/控钠刷脂', icon: '💧', tag: '脱水保肌' },
  { id: 'monster_mash', label: '拌饭/家常主餐', icon: '🥩', tag: '大口易吞' },
  { id: 'quick_breakfast', label: '快手早午餐', icon: '🍳', tag: '高蛋白省时' }
];

export interface PrepRecipeIngredientTemplate {
  foodId: string;
  role: 'protein' | 'carb' | 'veggie' | 'fat' | 'seasoning';
  baseGrams: number;
  minGrams?: number;
  maxGrams?: number;
}

export interface IfbbPrepRecipe {
  id: string;
  title: string;
  athleteInspiration: string;
  style: RecipeStyle;
  dietTags: RecipeDietTag[];
  scenario: Exclude<RecipeScenario, 'all'>;
  timingTag: WorkoutTimingTag;
  prepMinutes: number;
  antiDryTip: string;
  steps: string[];
  ingredients: PrepRecipeIngredientTemplate[];
}

export interface RecommendedRecipePlan {
  recipe: IfbbPrepRecipe;
  items: MealSubItem[];
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  sodiumMg: number;
  potassiumMg: number;
  matchScore: number;
  matchReason: string;
  isGapScaled: boolean;
  sodiumTrimmed: boolean;
}

export const IFBB_PREP_RECIPES: IfbbPrepRecipe[] = [
  {
    id: 'ifbb-cbum-pre-cream-of-rice',
    title: 'CBum 经典练前大米糊蓝莓碗',
    athleteInspiration: 'Chris Bumstead / Hany Rambod 练前90分钟充能配方',
    style: 'ifbb_pro',
    dietTags: ['supplement', 'dairy_oat'],
    scenario: 'pre_workout',
    timingTag: 'pre_workout',
    prepMinutes: 5,
    antiDryTip: '米糊用热水边倒边快速搅拌至酸奶状，待微温后再拌入乳清蛋白粉，丝滑不结块。',
    steps: [
      '干大米糊加约 3.5 倍开水快速搅匀，微波高火 45 秒或静置 2 分钟至浓稠顺滑。',
      '降温至约 60°C 后拌入乳清蛋白粉、肉桂粉与海盐（海盐助练时肌肉泵感）。',
      '表面铺上鲜蓝莓并淋上无糖花生酱，练前 60~90 分钟食用。'
    ],
    ingredients: [
      { foodId: 'raw-cream-of-rice', role: 'carb', baseGrams: 70, minGrams: 35, maxGrams: 110 },
      { foodId: 'dairy-whey-protein', role: 'protein', baseGrams: 40, minGrams: 25, maxGrams: 60 },
      { foodId: 'fruit-blueberry', role: 'carb', baseGrams: 60, minGrams: 30, maxGrams: 100 },
      { foodId: 'cond-peanut-butter', role: 'fat', baseGrams: 10, minGrams: 5, maxGrams: 15 },
      { foodId: 'cond-cinnamon', role: 'seasoning', baseGrams: 2 },
      { foodId: 'cond-sea-salt', role: 'seasoning', baseGrams: 1 }
    ]
  },
  {
    id: 'ifbb-post-zero-fat-cream-of-rice',
    title: '练后极低脂乳清香蕉大米糊',
    athleteInspiration: '奥赛练后黄金窗口 0额外油脂快碳组合',
    style: 'ifbb_pro',
    dietTags: ['supplement', 'dairy_oat'],
    scenario: 'post_workout',
    timingTag: 'post_workout',
    prepMinutes: 4,
    antiDryTip: '练后不加任何油脂与坚果，确保碳水与氨基酸最快排空入肌糖原，香蕉切片压泥香甜顺口。',
    steps: [
      '干大米糊加开水搅匀成细腻米糊，撒入肉桂粉和零卡糖提香。',
      '香蕉切片铺碗中，稍降温后拌入乳清蛋白粉搅匀。',
      '训练结束后 30~60 分钟内食用，几乎无胃肠负担。'
    ],
    ingredients: [
      { foodId: 'raw-cream-of-rice', role: 'carb', baseGrams: 75, minGrams: 40, maxGrams: 115 },
      { foodId: 'dairy-whey-protein', role: 'protein', baseGrams: 45, minGrams: 30, maxGrams: 65 },
      { foodId: 'fruit-banana', role: 'carb', baseGrams: 80, minGrams: 40, maxGrams: 120 },
      { foodId: 'cond-cinnamon', role: 'seasoning', baseGrams: 2 },
      { foodId: 'cond-zero-cal-sweetener', role: 'seasoning', baseGrams: 3 }
    ]
  },
  {
    id: 'ifbb-derek-tilapia-rice-asparagus',
    title: 'Derek 冠军罗非鱼芦笋米饭盒',
    athleteInspiration: 'Derek Lunsford 备赛高频白肉鱼餐',
    style: 'ifbb_pro',
    dietTags: ['seafood'],
    scenario: 'post_workout',
    timingTag: 'post_workout',
    prepMinutes: 15,
    antiDryTip: '罗非鱼柳双面轻抹柠檬汁与黑胡椒，空气炸锅 185°C 仅烤 8 分钟，锁水鲜嫩完全不腥不柴。',
    steps: [
      '生大米淘洗电饭煲蒸熟；芦笋切去老根焯水 90 秒捞出。',
      '生罗非鱼柳吸干水分，抹柠檬汁、黑胡椒辣椒粉和海盐，空气炸锅 185°C 烤 8 分钟。',
      '与热米饭、脆芦笋装盒，低脂高蛋白极易消化。'
    ],
    ingredients: [
      { foodId: 'raw-tilapia', role: 'protein', baseGrams: 220, minGrams: 150, maxGrams: 320 },
      { foodId: 'raw-white-rice', role: 'carb', baseGrams: 80, minGrams: 40, maxGrams: 120 },
      { foodId: 'raw-asparagus', role: 'veggie', baseGrams: 120 },
      { foodId: 'cond-lemon-juice', role: 'seasoning', baseGrams: 15 },
      { foodId: 'cond-dry-spices', role: 'seasoning', baseGrams: 2 },
      { foodId: 'cond-sea-salt', role: 'seasoning', baseGrams: 1 }
    ]
  },
  {
    id: 'ifbb-cn-thai-shredded-chicken',
    title: '泰式酸辣 0脂手撕鸡胸配白米饭',
    athleteInspiration: '国内 IFBB Pro 备赛高频抗柴鸡胸神器',
    style: 'ifbb_pro',
    dietTags: ['poultry_egg'],
    scenario: 'post_workout',
    timingTag: 'post_workout',
    prepMinutes: 15,
    antiDryTip: '鸡胸水开后关火盖盖焖泡 12 分钟（低温焖熟法），撕丝后拌柠檬小米辣汁，嫩滑多汁彻底告别柴鸡胸。',
    steps: [
      '生鸡胸对半片开，水沸下锅煮 1 分钟立刻关火，加盖焖 12 分钟至刚好熟透。',
      '捞出过凉水撕成细鸡丝，黄瓜切丝垫底；生大米同步蒸熟。',
      '用鲜柠檬汁、薄盐生抽、小米辣蒜末和少许零卡糖调成泰式酸辣汁淋匀。'
    ],
    ingredients: [
      { foodId: 'raw-chicken-breast', role: 'protein', baseGrams: 200, minGrams: 120, maxGrams: 280 },
      { foodId: 'raw-white-rice', role: 'carb', baseGrams: 75, minGrams: 35, maxGrams: 115 },
      { foodId: 'raw-cucumber', role: 'veggie', baseGrams: 150 },
      { foodId: 'cond-lemon-juice', role: 'seasoning', baseGrams: 15 },
      { foodId: 'cond-low-sodium-soy-sauce', role: 'seasoning', baseGrams: 10 },
      { foodId: 'cond-fresh-aromatics', role: 'seasoning', baseGrams: 8 },
      { foodId: 'cond-zero-cal-sweetener', role: 'seasoning', baseGrams: 3 }
    ]
  },
  {
    id: 'ifbb-monster-mash',
    title: 'Stan 怪兽拌饭（95瘦牛肉末+热饭+菠菜）',
    athleteInspiration: 'Stan Efferding Vertical Diet 经典 Monster Mash',
    style: 'ifbb_pro',
    dietTags: ['beef_lamb'],
    scenario: 'monster_mash',
    timingTag: 'post_workout',
    prepMinutes: 14,
    antiDryTip: '牛肉末炒散后加 50ml 温水或高汤与热米饭同焖拌匀，半湿润勺子挖着吃，完全不噎人且吸收极快。',
    steps: [
      '不粘锅干锅中火下 95 瘦牛肉末快速划散炒至变色，撒黑胡椒与海盐。',
      '放入洗净切段的鲜菠菜与少许热水焖 1 分钟至菠菜软嫩。',
      '将热腾腾的白米饭直接倒入锅中与肉末汤汁拌匀即可大口开吃。'
    ],
    ingredients: [
      { foodId: 'raw-extra-lean-ground-beef', role: 'protein', baseGrams: 200, minGrams: 130, maxGrams: 280 },
      { foodId: 'raw-white-rice', role: 'carb', baseGrams: 85, minGrams: 45, maxGrams: 130 },
      { foodId: 'raw-spinach', role: 'veggie', baseGrams: 150 },
      { foodId: 'cond-sea-salt', role: 'seasoning', baseGrams: 1.5 },
      { foodId: 'cond-dry-spices', role: 'seasoning', baseGrams: 2 }
    ]
  },
  {
    id: 'ifbb-black-pepper-lean-beef-brown-rice',
    title: '逆纹嫩滑黑椒牛霖配糙米西兰花',
    athleteInspiration: '古典健体非赛/稳步减脂标准备餐盒',
    style: 'ifbb_pro',
    dietTags: ['beef_lamb'],
    scenario: 'monster_mash',
    timingTag: 'regular',
    prepMinutes: 18,
    antiDryTip: '牛霖务必垂直纹理切薄片，加 2 勺清水抓打上浆再下热锅快炒 45 秒出锅，咬感弹嫩不塞牙。',
    steps: [
      '生糙米提前浸泡 30 分钟后蒸熟；西兰花切小朵沸水焯 2 分钟。',
      '牛霖逆纹切薄片，用薄盐生抽和黑胡椒抓匀静置 5 分钟。',
      '不粘锅喷 1 秒橄榄油大火快炒牛肉 45 秒变色即出锅，配糙米饭与西兰花装盒。'
    ],
    ingredients: [
      { foodId: 'raw-lean-beef', role: 'protein', baseGrams: 200, minGrams: 120, maxGrams: 280 },
      { foodId: 'raw-brown-rice', role: 'carb', baseGrams: 75, minGrams: 40, maxGrams: 115 },
      { foodId: 'raw-broccoli', role: 'veggie', baseGrams: 150 },
      { foodId: 'cond-olive-oil-spray', role: 'fat', baseGrams: 2 },
      { foodId: 'cond-dry-spices', role: 'seasoning', baseGrams: 2 },
      { foodId: 'cond-low-sodium-soy-sauce', role: 'seasoning', baseGrams: 10 }
    ]
  },
  {
    id: 'ifbb-wasabi-chicken-sweet-potato',
    title: '日式青芥末冷吃鸡小胸配烤红薯',
    athleteInspiration: '备赛期解腻神器 · 零油高饱腹练前餐',
    style: 'ifbb_pro',
    dietTags: ['poultry_egg'],
    scenario: 'pre_workout',
    timingTag: 'pre_workout',
    prepMinutes: 18,
    antiDryTip: '鸡小胸比鸡大胸肌纤维更细腻，沸水下锅小火微煮 6 分钟切厚片，蘸青芥末薄盐生抽瞬间开胃。',
    steps: [
      '红薯切厚块空气炸锅 190°C 烤 18 分钟或上锅蒸熟；西兰花焯水控干。',
      '鸡小胸冷水加姜片微沸煮 6 分钟关火焖 3 分钟，取出切片。',
      '薄盐生抽、米醋与青芥末调成蘸碟，搭配鸡小胸与红薯练前 90 分钟吃。'
    ],
    ingredients: [
      { foodId: 'raw-chicken-tenderloin', role: 'protein', baseGrams: 190, minGrams: 120, maxGrams: 260 },
      { foodId: 'raw-sweet-potato', role: 'carb', baseGrams: 220, minGrams: 120, maxGrams: 350 },
      { foodId: 'raw-broccoli', role: 'veggie', baseGrams: 140 },
      { foodId: 'cond-wasabi', role: 'seasoning', baseGrams: 3 },
      { foodId: 'cond-low-sodium-soy-sauce', role: 'seasoning', baseGrams: 10 },
      { foodId: 'cond-vinegar', role: 'seasoning', baseGrams: 5 }
    ]
  },
  {
    id: 'ifbb-cbum-oat-eggwhite-pancake',
    title: 'CBum 蛋白液燕麦蓝莓松饼',
    athleteInspiration: 'Chris Bumstead 晨起第一餐备赛薄饼',
    style: 'ifbb_pro',
    dietTags: ['poultry_egg', 'dairy_oat'],
    scenario: 'quick_breakfast',
    timingTag: 'regular',
    prepMinutes: 8,
    antiDryTip: '燕麦、蛋白液和全蛋一起静置 2 分钟让燕麦吸湿，中小火加盖煎至表面起泡翻面，松软像蛋糕不干噎。',
    steps: [
      '碗中混合纯燕麦片、纯鸡蛋白、全鸡蛋液、肉桂粉与零卡糖，静置 2 分钟。',
      '平底不粘锅中小火倒入面糊，表面按入鲜蓝莓，加盖煎 2 分钟。',
      '底部定型后翻面再煎 90 秒即可出锅切块。'
    ],
    ingredients: [
      { foodId: 'raw-egg-white', role: 'protein', baseGrams: 250, minGrams: 150, maxGrams: 350 },
      { foodId: 'raw-whole-egg', role: 'protein', baseGrams: 50, minGrams: 50, maxGrams: 100 },
      { foodId: 'raw-rolled-oats', role: 'carb', baseGrams: 55, minGrams: 30, maxGrams: 95 },
      { foodId: 'fruit-blueberry', role: 'carb', baseGrams: 60, minGrams: 30, maxGrams: 100 },
      { foodId: 'cond-cinnamon', role: 'seasoning', baseGrams: 2 },
      { foodId: 'cond-zero-cal-sweetener', role: 'seasoning', baseGrams: 4 }
    ]
  },
  {
    id: 'ifbb-peakweek-cod-asparagus',
    title: '冲刺周清蒸真鳕鱼配双倍芦笋（极低钠）',
    athleteInspiration: 'Peak Week 控水控钠脱水冲刺餐',
    style: 'ifbb_pro',
    dietTags: ['seafood'],
    scenario: 'low_carb_cut',
    timingTag: 'regular',
    prepMinutes: 12,
    antiDryTip: '真鳕鱼肉质呈蒜瓣状且脂肪不到 1%，铺姜蒜末大火仅蒸 7 分钟，淋鲜柠檬汁提鲜零额外钠负担。',
    steps: [
      '生真鳕鱼擦干表面，铺蒜末姜末与黑胡椒，水开后大火隔水蒸 7 分钟。',
      '双倍份量芦笋（天然利尿钾源）沸水烫熟 90 秒摆盘。',
      '出锅均匀挤上鲜柠檬汁，不额外加盐，极致控钠脱水。'
    ],
    ingredients: [
      { foodId: 'raw-cod', role: 'protein', baseGrams: 240, minGrams: 160, maxGrams: 340 },
      { foodId: 'raw-asparagus', role: 'veggie', baseGrams: 220 },
      { foodId: 'cond-lemon-juice', role: 'seasoning', baseGrams: 15 },
      { foodId: 'cond-fresh-aromatics', role: 'seasoning', baseGrams: 8 },
      { foodId: 'cond-dry-spices', role: 'seasoning', baseGrams: 2 }
    ]
  },
  {
    id: 'ifbb-lowcarb-salmon-spinach-mushroom',
    title: '低碳燃脂香煎三文鱼菠菜口蘑盘',
    athleteInspiration: '低碳休息日 Omega-3 稳激素抗饿配方',
    style: 'ifbb_pro',
    dietTags: ['seafood'],
    scenario: 'low_carb_cut',
    timingTag: 'regular',
    prepMinutes: 12,
    antiDryTip: '三文鱼皮朝下冷锅不放油小火逼出自身鱼油，再用锅底余油煎口蘑和菠菜，香气四溢且不多吃一滴多余油。',
    steps: [
      '三文鱼撒海盐与黑胡椒，鱼皮朝下放入干不粘锅，中小火煎 3 分钟逼出鱼油。',
      '翻面再煎 2 分钟至七八分熟盛出，挤上鲜柠檬汁。',
      '直接利用锅底鱼油煎香口蘑片与鲜菠菜，装盘即成。'
    ],
    ingredients: [
      { foodId: 'raw-salmon', role: 'protein', baseGrams: 180, minGrams: 120, maxGrams: 240 },
      { foodId: 'raw-spinach', role: 'veggie', baseGrams: 150 },
      { foodId: 'raw-button-mushroom', role: 'veggie', baseGrams: 120 },
      { foodId: 'cond-lemon-juice', role: 'seasoning', baseGrams: 10 },
      { foodId: 'cond-dry-spices', role: 'seasoning', baseGrams: 2 },
      { foodId: 'cond-sea-salt', role: 'seasoning', baseGrams: 1 }
    ]
  },
  {
    id: 'ifbb-legday-shrimp-rice-noodles',
    title: '高碳练腿日鲜虾仁酸辣拌米粉',
    athleteInspiration: '腿背大肌群高碳回补 · 零脂高碳快吸主食',
    style: 'ifbb_pro',
    dietTags: ['seafood'],
    scenario: 'post_workout',
    timingTag: 'post_workout',
    prepMinutes: 14,
    antiDryTip: '纯干米粉几乎 0 脂肪且滑爽好吞咽，练腿后胃口差时用醋和小米辣激出鲜香，轻松吃下高碳水。',
    steps: [
      '干米粉温水泡软后沸水煮 5 分钟过凉沥干；菠菜烫 30 秒捞出。',
      '鲜虾仁开背去虾线，沸水焯烫 90 秒变红卷曲立刻捞出保持弹牙。',
      '薄盐生抽、陈醋、小米辣蒜末拌匀淋在米粉与虾仁上。'
    ],
    ingredients: [
      { foodId: 'raw-shrimp', role: 'protein', baseGrams: 220, minGrams: 150, maxGrams: 300 },
      { foodId: 'raw-dry-rice-noodles', role: 'carb', baseGrams: 85, minGrams: 45, maxGrams: 125 },
      { foodId: 'raw-spinach', role: 'veggie', baseGrams: 120 },
      { foodId: 'cond-low-sodium-soy-sauce', role: 'seasoning', baseGrams: 10 },
      { foodId: 'cond-fresh-aromatics', role: 'seasoning', baseGrams: 8 },
      { foodId: 'cond-vinegar', role: 'seasoning', baseGrams: 8 }
    ]
  },
  {
    id: 'ifbb-korean-lean-beef-bibimbap',
    title: '韩式低脂牛肉末温泉蛋拌饭',
    athleteInspiration: '减脂期欺骗餐平替 · 高满足感备赛拌饭',
    style: 'ifbb_pro',
    dietTags: ['beef_lamb', 'poultry_egg'],
    scenario: 'monster_mash',
    timingTag: 'regular',
    prepMinutes: 16,
    antiDryTip: '用一颗无油溏心蛋液 + 15g 韩式低脂拌饭辣酱裹匀米饭和牛肉末，香辣流心像外卖石锅拌饭一样过瘾。',
    steps: [
      '生大米蒸熟；菠菜与胡萝卜丝沸水焯熟沥干。',
      '不粘锅干炒 95 瘦牛肉末至熟，旁边无油煎一颗半熟溏心蛋。',
      '全部码在热米饭上，加一勺韩式低脂辣酱趁热拌匀。'
    ],
    ingredients: [
      { foodId: 'raw-extra-lean-ground-beef', role: 'protein', baseGrams: 170, minGrams: 110, maxGrams: 240 },
      { foodId: 'raw-whole-egg', role: 'protein', baseGrams: 50, minGrams: 50, maxGrams: 100 },
      { foodId: 'raw-white-rice', role: 'carb', baseGrams: 75, minGrams: 40, maxGrams: 115 },
      { foodId: 'raw-spinach', role: 'veggie', baseGrams: 120 },
      { foodId: 'raw-carrot', role: 'veggie', baseGrams: 80 },
      { foodId: 'cond-korean-chili', role: 'seasoning', baseGrams: 15 }
    ]
  },
  {
    id: 'ifbb-pre-purple-potato-chicken',
    title: '练前稳糖紫薯低温嫩鸡胸餐',
    athleteInspiration: '低 GI 持续供能 · 防练中低血糖头晕',
    style: 'ifbb_pro',
    dietTags: ['poultry_egg'],
    scenario: 'pre_workout',
    timingTag: 'pre_workout',
    prepMinutes: 18,
    antiDryTip: '鸡胸密封袋排除空气后 68°C 热水焖泡 20 分钟（家用简易舒肥），切开爆汁粉嫩，配微甜紫薯极顺口。',
    steps: [
      '生紫薯去皮切块上锅蒸 15 分钟至粉糯；芦笋最后 2 分钟同锅蒸熟。',
      '生鸡胸撒黑胡椒孜然粉和海盐，密封袋热水焖熟或少水加盖焖煎 6 分钟。',
      '切片装盘，练前 75~90 分钟食用，血糖平稳持久输出。'
    ],
    ingredients: [
      { foodId: 'raw-chicken-breast', role: 'protein', baseGrams: 190, minGrams: 120, maxGrams: 260 },
      { foodId: 'raw-purple-potato', role: 'carb', baseGrams: 240, minGrams: 130, maxGrams: 360 },
      { foodId: 'raw-asparagus', role: 'veggie', baseGrams: 120 },
      { foodId: 'cond-dry-spices', role: 'seasoning', baseGrams: 2 },
      { foodId: 'cond-sea-salt', role: 'seasoning', baseGrams: 1 }
    ]
  },
  {
    id: 'ifbb-fivespice-beef-shank-yam',
    title: '五香卤牛腱配粉糯铁棍山药',
    athleteInspiration: '中式养胃备赛餐 · 可提前一次批量卤制3天量',
    style: 'ifbb_pro',
    dietTags: ['beef_lamb'],
    scenario: 'monster_mash',
    timingTag: 'regular',
    prepMinutes: 25,
    antiDryTip: '牛腱自带薄筋膜，高压锅压 22 分钟后浸泡原汤放凉再逆纹切薄片，口感筋道湿润，放冰箱复热也不柴。',
    steps: [
      '生牛腱焯水去血沫，加薄盐生抽、五香粉/干香料、姜蒜与足量清水高压锅压 22 分钟。',
      '铁棍山药去皮切段蒸 12 分钟；西兰花沸水焯 90 秒。',
      '牛腱捞出逆纹切片，搭配绵密山药与西兰花，对肠胃极其友好。'
    ],
    ingredients: [
      { foodId: 'raw-beef-shank', role: 'protein', baseGrams: 200, minGrams: 130, maxGrams: 280 },
      { foodId: 'raw-yam', role: 'carb', baseGrams: 260, minGrams: 140, maxGrams: 380 },
      { foodId: 'raw-broccoli', role: 'veggie', baseGrams: 150 },
      { foodId: 'cond-low-sodium-soy-sauce', role: 'seasoning', baseGrams: 12 },
      { foodId: 'cond-dry-spices', role: 'seasoning', baseGrams: 2 },
      { foodId: 'cond-fresh-aromatics', role: 'seasoning', baseGrams: 10 }
    ]
  },
  {
    id: 'ifbb-tomato-basa-rice-stew',
    title: '番茄浓汤巴沙鱼烩米饭',
    athleteInspiration: '零刺易消化暖胃练后餐 · 鲜甜汤泡饭',
    style: 'ifbb_pro',
    dietTags: ['seafood'],
    scenario: 'post_workout',
    timingTag: 'post_workout',
    prepMinutes: 14,
    antiDryTip: '番茄切丁加蒜末少水熬成浓汁，巴沙鱼柳切厚块滑入微沸汤中仅煮 2 分钟，入口即化拌饭超绝。',
    steps: [
      '生大米提前蒸熟；生番茄去皮切碎丁，生巴沙鱼切大块用黑胡椒抓匀。',
      '锅内不放油下蒜末番茄丁加半碗水大火熬出浓稠红汤，加海盐调味。',
      '转中小火滑入巴沙鱼块煮 2 分钟至熟，整锅连汤浇在热米饭上。'
    ],
    ingredients: [
      { foodId: 'raw-basa-fillet', role: 'protein', baseGrams: 250, minGrams: 160, maxGrams: 340 },
      { foodId: 'raw-white-rice', role: 'carb', baseGrams: 75, minGrams: 40, maxGrams: 115 },
      { foodId: 'raw-tomato', role: 'veggie', baseGrams: 220 },
      { foodId: 'cond-fresh-aromatics', role: 'seasoning', baseGrams: 8 },
      { foodId: 'cond-sea-salt', role: 'seasoning', baseGrams: 1 },
      { foodId: 'cond-dry-spices', role: 'seasoning', baseGrams: 1.5 }
    ]
  },
  {
    id: 'ifbb-savory-egg-oatmeal-porridge',
    title: '5分钟咸口滑蛋菠菜燕麦粥',
    athleteInspiration: '中式早八人快手备赛粥 · 不甜腻高蛋白',
    style: 'ifbb_pro',
    dietTags: ['poultry_egg', 'dairy_oat'],
    scenario: 'quick_breakfast',
    timingTag: 'regular',
    prepMinutes: 5,
    antiDryTip: '燕麦煮开转极小火，画圈淋入蛋清与全蛋液关火余温滑熟，瞬间变成广式生滚粥般丝滑的蛋花燕麦粥。',
    steps: [
      '小奶锅加 350ml 清水烧开，倒入纯燕麦片与菠菜碎中火煮 2 分钟。',
      '转小火缓慢淋入纯鸡蛋白和打散的全蛋液，顺时针轻推形成嫩滑蛋花。',
      '关火淋少许薄盐生抽与黑胡椒粉，5 分钟搞定热乎早餐。'
    ],
    ingredients: [
      { foodId: 'raw-egg-white', role: 'protein', baseGrams: 220, minGrams: 140, maxGrams: 320 },
      { foodId: 'raw-whole-egg', role: 'protein', baseGrams: 50, minGrams: 50, maxGrams: 100 },
      { foodId: 'raw-rolled-oats', role: 'carb', baseGrams: 50, minGrams: 30, maxGrams: 90 },
      { foodId: 'raw-spinach', role: 'veggie', baseGrams: 100 },
      { foodId: 'cond-low-sodium-soy-sauce', role: 'seasoning', baseGrams: 8 },
      { foodId: 'cond-dry-spices', role: 'seasoning', baseGrams: 1.5 }
    ]
  },
  {
    id: 'ifbb-lowcarb-balsamic-sirloin-salad',
    title: '低碳黑醋西冷牛排口蘑温沙拉',
    athleteInspiration: '休息日高满足低碳晚餐 · 慢消化抗夜饿',
    style: 'ifbb_pro',
    dietTags: ['beef_lamb'],
    scenario: 'low_carb_cut',
    timingTag: 'regular',
    prepMinutes: 14,
    antiDryTip: '西冷牛排干煎至 5~7 分熟后务必静置醒肉 4 分钟再切条，锁住肉汁，淋意式巴萨米克黑醋酸甜解腻。',
    steps: [
      '西冷牛排双面撒黑胡椒与海盐，热锅每面大火煎 90 秒，盛出静置醒肉 4 分钟。',
      '同锅干煎口蘑片至微微焦香出汁；生菜洗净撕大块铺盘。',
      '牛排斜切厚条与热口蘑码在生菜上，淋意式黑醋即成。'
    ],
    ingredients: [
      { foodId: 'raw-beef-sirloin', role: 'protein', baseGrams: 180, minGrams: 120, maxGrams: 250 },
      { foodId: 'raw-button-mushroom', role: 'veggie', baseGrams: 120 },
      { foodId: 'raw-lettuce', role: 'veggie', baseGrams: 150 },
      { foodId: 'cond-balsamic-vinegar', role: 'seasoning', baseGrams: 12 },
      { foodId: 'cond-dry-spices', role: 'seasoning', baseGrams: 2 },
      { foodId: 'cond-sea-salt', role: 'seasoning', baseGrams: 1 }
    ]
  },
  {
    id: 'ifbb-bedtime-greek-yogurt-bowl',
    title: '睡前缓释希腊酸奶巴旦木草莓碗',
    athleteInspiration: 'IFBB 睡前抗分解蛋白甜品 · 酪蛋白缓释保肌',
    style: 'ifbb_pro',
    dietTags: ['supplement', 'dairy_oat'],
    scenario: 'low_carb_cut',
    timingTag: 'before_bed',
    prepMinutes: 3,
    antiDryTip: '乳清蛋白粉拌入浓稠希腊酸奶瞬间变成冰淇淋慕斯质地，配脆巴旦木与草莓，解馋抗饿助安眠。',
    steps: [
      '无糖希腊酸奶与乳清蛋白粉、肉桂粉充分拌匀成丝滑慕斯糊。',
      '草莓切半铺面，撒上原味巴旦木增加优质脂肪延缓夜间吸收。',
      '睡前 45~60 分钟食用，夜间持续供氨防肌肉分解。'
    ],
    ingredients: [
      { foodId: 'dairy-greek-yogurt', role: 'protein', baseGrams: 180, minGrams: 120, maxGrams: 260 },
      { foodId: 'dairy-whey-protein', role: 'protein', baseGrams: 25, minGrams: 15, maxGrams: 45 },
      { foodId: 'fruit-strawberry', role: 'carb', baseGrams: 100, minGrams: 50, maxGrams: 160 },
      { foodId: 'nut-almonds', role: 'fat', baseGrams: 15, minGrams: 10, maxGrams: 25 },
      { foodId: 'cond-cinnamon', role: 'seasoning', baseGrams: 1.5 }
    ]
  },

  // ===================== 10 Everyday Chinese Home-Style Healthy Recipes =====================
  {
    id: 'home-tomato-egg-rice',
    title: '家常少油番茄滑蛋配白米饭',
    athleteInspiration: '国民下饭菜减脂版 · 仅用 5g 橄榄油同样浓汁香甜',
    style: 'home_tasty',
    dietTags: ['poultry_egg'],
    scenario: 'monster_mash',
    timingTag: 'regular',
    prepMinutes: 10,
    antiDryTip: '蛋液加 1 勺清水打匀，不粘锅少油微定型就盛出；番茄炒出红沙汁后再回锅裹蛋，嫩滑多汁完全不用重油。',
    steps: [
      '生大米淘洗蒸熟；番茄切滚刀块，全鸡蛋液加少许清水与一半食盐打匀。',
      '不粘锅下 5g 橄榄油中火将蛋液滑炒至八分熟盛出，利用底油炒香葱蒜与番茄块至软烂出汁。',
      '倒回滑蛋与余下食盐翻匀 15 秒，直接浇在热腾腾的白米饭上开吃。'
    ],
    ingredients: [
      { foodId: 'raw-whole-egg', role: 'protein', baseGrams: 150, minGrams: 100, maxGrams: 200 },
      { foodId: 'raw-tomato', role: 'veggie', baseGrams: 220 },
      { foodId: 'raw-white-rice', role: 'carb', baseGrams: 75, minGrams: 40, maxGrams: 115 },
      { foodId: 'cond-olive-oil', role: 'fat', baseGrams: 5, minGrams: 3, maxGrams: 8 },
      { foodId: 'cond-table-salt', role: 'seasoning', baseGrams: 1.5 }
    ]
  },
  {
    id: 'home-pepper-pork-rice',
    title: '彩椒青椒快炒猪里脊丝盖饭',
    athleteInspiration: '中式小炒盖饭健康版 · 纯瘦里脊嫩滑不油腻',
    style: 'home_tasty',
    dietTags: ['pork'],
    scenario: 'monster_mash',
    timingTag: 'regular',
    prepMinutes: 12,
    antiDryTip: '猪里脊顺纹切细丝，用 1 勺薄盐生抽和 2 勺清水反复抓吸至发粘再快炒 1 分钟，堪比大厨上浆的滑嫩口感。',
    steps: [
      '生大米蒸熟；生猪里脊切丝用一半薄盐生抽抓水腌 5 分钟，彩椒青椒切丝。',
      '不粘锅下 5g 食用油中大火滑炒里脊丝变色盛出，留底油快炒彩椒丝断生。',
      '肉丝回锅淋入剩余薄盐生抽大火翻匀 20 秒，盖在热米饭上即可。'
    ],
    ingredients: [
      { foodId: 'raw-pork-tenderloin', role: 'protein', baseGrams: 180, minGrams: 120, maxGrams: 250 },
      { foodId: 'raw-bell-pepper', role: 'veggie', baseGrams: 150 },
      { foodId: 'raw-white-rice', role: 'carb', baseGrams: 75, minGrams: 40, maxGrams: 115 },
      { foodId: 'cond-cooking-oil', role: 'fat', baseGrams: 5, minGrams: 3, maxGrams: 8 },
      { foodId: 'cond-low-sodium-soy-sauce', role: 'seasoning', baseGrams: 10 }
    ]
  },
  {
    id: 'home-tomato-potato-beef',
    title: '家常番茄土豆炖瘦牛肉配米饭',
    athleteInspiration: '暖胃经典家常炖菜 · 高蛋白双碳水饱腹又解馋',
    style: 'home_tasty',
    dietTags: ['beef_lamb'],
    scenario: 'pre_workout',
    timingTag: 'pre_workout',
    prepMinutes: 25,
    antiDryTip: '瘦牛肉切 2cm 见方小块，冷水焯去血沫后与番茄块同炖 20 分钟，番茄果酸天然嫩化肉纤维，绵软入味。',
    steps: [
      '瘦牛肉切块冷水焯水沥干；土豆去皮切块，番茄切块；大米同步蒸熟。',
      '锅内放 4g 橄榄油炒出番茄浓汁，下牛肉块、薄盐生抽与没过食材的清水小火炖 15 分钟。',
      '加入土豆块继续炖 10 分钟至汤汁微浓，拌着热米饭吃香浓暖胃。'
    ],
    ingredients: [
      { foodId: 'raw-lean-beef', role: 'protein', baseGrams: 180, minGrams: 120, maxGrams: 260 },
      { foodId: 'raw-potato', role: 'carb', baseGrams: 150, minGrams: 80, maxGrams: 220 },
      { foodId: 'raw-tomato', role: 'veggie', baseGrams: 180 },
      { foodId: 'raw-white-rice', role: 'carb', baseGrams: 50, minGrams: 25, maxGrams: 85 },
      { foodId: 'cond-olive-oil', role: 'fat', baseGrams: 4, minGrams: 2, maxGrams: 6 },
      { foodId: 'cond-low-sodium-soy-sauce', role: 'seasoning', baseGrams: 10 }
    ]
  },
  {
    id: 'home-garlic-shrimp-vermicelli',
    title: '蒜蓉粉丝蒸鲜虾仁配清焯生菜',
    athleteInspiration: '广式酒楼人气硬菜家庭低脂版 · 极低脂鲜掉眉毛',
    style: 'home_tasty',
    dietTags: ['seafood'],
    scenario: 'post_workout',
    timingTag: 'post_workout',
    prepMinutes: 14,
    antiDryTip: '干粉丝温水泡软铺盘底吸收虾汁，鲜虾仁码在表面铺蒜蓉小米辣大火仅蒸 6 分钟，虾肉弹牙粉丝爽滑。',
    steps: [
      '干粉丝温水泡软剪段铺深盘底；鲜虾仁开背去线码在粉丝上，铺满蒜末与小米辣。',
      '水开后大火隔水蒸 6 分钟，出锅淋薄盐生抽与少许芝麻香油激香。',
      '同步将鲜生菜沸水清焯 30 秒沥干配盘，高蛋白极低脂练后也绝配。'
    ],
    ingredients: [
      { foodId: 'raw-shrimp', role: 'protein', baseGrams: 200, minGrams: 130, maxGrams: 280 },
      { foodId: 'raw-dry-rice-noodles', role: 'carb', baseGrams: 70, minGrams: 40, maxGrams: 110 },
      { foodId: 'raw-lettuce', role: 'veggie', baseGrams: 150 },
      { foodId: 'cond-fresh-aromatics', role: 'seasoning', baseGrams: 10 },
      { foodId: 'cond-low-sodium-soy-sauce', role: 'seasoning', baseGrams: 10 },
      { foodId: 'cond-sesame-oil', role: 'fat', baseGrams: 3, minGrams: 2, maxGrams: 5 }
    ]
  },
  {
    id: 'home-tofu-mushroom-chicken',
    title: '北豆腐鲜香菇滑鸡胸煲配糙米饭',
    athleteInspiration: '动植物双蛋白家常鲜煲 · 香菇提鲜让鸡胸不再寡淡',
    style: 'home_tasty',
    dietTags: ['poultry_egg'],
    scenario: 'pre_workout',
    timingTag: 'pre_workout',
    prepMinutes: 18,
    antiDryTip: '鸡胸切薄片与鲜香菇、北豆腐小火加盖微焖 6 分钟，吸收菌菇鲜汁与蚝油醇香，豆腐软嫩鸡肉多汁。',
    steps: [
      '生糙米提前浸泡蒸熟；北豆腐切厚片，鲜香菇切片，鸡胸肉切薄片用少许蚝油抓匀。',
      '砂锅或不粘锅抹 3g 橄榄油煎香香菇片与豆腐块，加入半碗清水与剩余蚝油煮沸。',
      '平铺滑入鸡胸片加盖中小火焖煮 5 分钟至熟透，配糙米饭一起吃鲜美饱腹。'
    ],
    ingredients: [
      { foodId: 'raw-chicken-breast', role: 'protein', baseGrams: 150, minGrams: 100, maxGrams: 220 },
      { foodId: 'soy-firm-tofu', role: 'protein', baseGrams: 120, minGrams: 80, maxGrams: 180 },
      { foodId: 'raw-shiitake-mushroom', role: 'veggie', baseGrams: 100 },
      { foodId: 'raw-brown-rice', role: 'carb', baseGrams: 65, minGrams: 35, maxGrams: 100 },
      { foodId: 'cond-oyster-sauce', role: 'seasoning', baseGrams: 10 },
      { foodId: 'cond-olive-oil', role: 'fat', baseGrams: 3, minGrams: 2, maxGrams: 5 }
    ]
  },
  {
    id: 'home-shrimp-mushroom-buckwheat',
    title: '鲜虾仁口蘑娃娃菜鲜汤荞麦面',
    athleteInspiration: '10分钟一锅出家常鲜汤面 · 口蘑吊出奶白高汤零负担',
    style: 'home_tasty',
    dietTags: ['seafood'],
    scenario: 'post_workout',
    timingTag: 'post_workout',
    prepMinutes: 12,
    antiDryTip: '口蘑切片干锅煸出汁水后再冲入开水，无需高汤料就能煮出鲜甜汤底；虾仁最后 90 秒下锅保持脆弹。',
    steps: [
      '口蘑切片干锅小火焙香出汁，冲入足量开水下娃娃菜煮沸 2 分钟。',
      '下入干荞麦面煮约 4 分钟至软韧，加入食盐调味。',
      '最后下鲜虾仁烫煮 90 秒变红即关火，出锅点 2g 芝麻香油提香。'
    ],
    ingredients: [
      { foodId: 'raw-shrimp', role: 'protein', baseGrams: 200, minGrams: 130, maxGrams: 280 },
      { foodId: 'raw-dry-buckwheat-noodles', role: 'carb', baseGrams: 75, minGrams: 40, maxGrams: 115 },
      { foodId: 'raw-button-mushroom', role: 'veggie', baseGrams: 100 },
      { foodId: 'raw-napa-cabbage', role: 'veggie', baseGrams: 150 },
      { foodId: 'cond-table-salt', role: 'seasoning', baseGrams: 1.5 },
      { foodId: 'cond-sesame-oil', role: 'fat', baseGrams: 2, minGrams: 1, maxGrams: 4 }
    ]
  },
  {
    id: 'home-beef-broccoli-rice',
    title: '家常蒜香西兰花滑炒牛肉片配米饭',
    athleteInspiration: '经典中餐馆必点减脂复刻 · 菲力嫩片配爽脆西兰花',
    style: 'home_tasty',
    dietTags: ['beef_lamb'],
    scenario: 'monster_mash',
    timingTag: 'regular',
    prepMinutes: 14,
    antiDryTip: '牛里脊逆纹切薄片，加薄盐生抽抓匀后热锅仅快炒 45 秒出锅，配提前焯熟的西兰花合炒，绝不老柴。',
    steps: [
      '生大米蒸熟；西兰花切小朵沸水焯 90 秒沥干，牛里脊切薄片用薄盐生抽抓腌 5 分钟。',
      '不粘锅下 4g 橄榄油爆香蒜末，大火滑炒牛肉片 45 秒变色立刻倒入西兰花。',
      '大火翻炒 20 秒裹匀鲜汁出锅，盖在热米饭旁一盘搞定优质蛋白与蔬菜。'
    ],
    ingredients: [
      { foodId: 'raw-beef-tenderloin', role: 'protein', baseGrams: 170, minGrams: 110, maxGrams: 240 },
      { foodId: 'raw-broccoli', role: 'veggie', baseGrams: 160 },
      { foodId: 'raw-white-rice', role: 'carb', baseGrams: 75, minGrams: 40, maxGrams: 115 },
      { foodId: 'cond-olive-oil', role: 'fat', baseGrams: 4, minGrams: 2, maxGrams: 6 },
      { foodId: 'cond-low-sodium-soy-sauce', role: 'seasoning', baseGrams: 10 },
      { foodId: 'cond-fresh-aromatics', role: 'seasoning', baseGrams: 6 }
    ]
  },
  {
    id: 'home-egg-pork-noodle-soup',
    title: '早午餐8分钟·荷包蛋瘦肉菠菜清汤面',
    athleteInspiration: '中式家常治愈清汤面 · 零油炸快手高蛋白早午餐',
    style: 'home_tasty',
    dietTags: ['poultry_egg', 'pork'],
    scenario: 'quick_breakfast',
    timingTag: 'regular',
    prepMinutes: 8,
    antiDryTip: '水微沸时转小火贴水面打入整颗鸡蛋焖 2 分钟做无油水波荷包蛋，瘦肉片滚水下锅 40 秒即熟嫩滑不柴。',
    steps: [
      '锅中烧开清水转微沸，贴水面打入鸡蛋小火焖 2 分钟定型成水波荷包蛋。',
      '下入干挂面煮 3 分钟，碗底提前放薄盐生抽与 2g 芝麻香油冲入一勺面汤。',
      '出锅前 1 分钟放入猪里脊薄片与鲜菠菜烫熟，连汤盛入碗中即可享用。'
    ],
    ingredients: [
      { foodId: 'raw-whole-egg', role: 'protein', baseGrams: 50, minGrams: 50, maxGrams: 100 },
      { foodId: 'raw-pork-tenderloin', role: 'protein', baseGrams: 130, minGrams: 80, maxGrams: 200 },
      { foodId: 'raw-dry-noodles', role: 'carb', baseGrams: 75, minGrams: 40, maxGrams: 115 },
      { foodId: 'raw-spinach', role: 'veggie', baseGrams: 120 },
      { foodId: 'cond-low-sodium-soy-sauce', role: 'seasoning', baseGrams: 10 },
      { foodId: 'cond-sesame-oil', role: 'fat', baseGrams: 2, minGrams: 1, maxGrams: 4 }
    ]
  },
  {
    id: 'home-airfryer-drumstick-sweetpotato',
    title: '空气炸锅嫩烤去皮鸡腿配香甜红薯与黄瓜',
    athleteInspiration: '懒人零油烟空气炸锅神菜 · 去皮鸡腿比鸡胸嫩十倍',
    style: 'home_tasty',
    dietTags: ['poultry_egg'],
    scenario: 'low_carb_cut',
    timingTag: 'regular',
    prepMinutes: 18,
    antiDryTip: '去皮鸡腿肉自带恰到好处的肌间嫩度，用薄盐生抽和孜然黑胡椒抓腌 10 分钟，空气炸锅 185°C 烤 14 分钟外焦里嫩。',
    steps: [
      '去皮鸡腿肉划花刀，用薄盐生抽与孜然黑胡椒粉抓匀腌 10 分钟；红薯切厚块。',
      '空气炸锅 185°C 放入鸡腿肉与红薯块同烤 14 分钟，中途翻面一次至表皮微焦。',
      '鲜黄瓜洗净切条或拍块配盘解腻，无需一滴额外食用油也能吃出烧烤满足感。'
    ],
    ingredients: [
      { foodId: 'raw-skinless-chicken-thigh', role: 'protein', baseGrams: 200, minGrams: 130, maxGrams: 280 },
      { foodId: 'raw-sweet-potato', role: 'carb', baseGrams: 180, minGrams: 90, maxGrams: 280 },
      { foodId: 'raw-cucumber', role: 'veggie', baseGrams: 150 },
      { foodId: 'cond-low-sodium-soy-sauce', role: 'seasoning', baseGrams: 10 },
      { foodId: 'cond-dry-spices', role: 'seasoning', baseGrams: 2 }
    ]
  },
  {
    id: 'home-toast-egg-soymilk',
    title: '国民快手早餐·全麦吐司煎蛋配无糖豆浆',
    athleteInspiration: '5分钟上班族国民健康早餐 · 超市便利店轻松买齐',
    style: 'home_tasty',
    dietTags: ['poultry_egg'],
    scenario: 'quick_breakfast',
    timingTag: 'regular',
    prepMinutes: 5,
    antiDryTip: '平底锅喷 2 秒橄榄油小火盖盖焖煎双蛋，蛋白边缘微脆蛋黄流心，夹在烤脆全麦吐司与番茄片里超满足。',
    steps: [
      '不粘锅喷少许橄榄油小火煎熟鸡蛋，番茄切片备用。',
      '全麦吐司用干锅或烤面包机烤至微脆，夹入煎蛋与鲜番茄片做成开放三明治。',
      '搭配一杯温热无糖豆浆，5 分钟补齐优质动植物蛋白与复合碳水。'
    ],
    ingredients: [
      { foodId: 'staple-wholewheat-bread', role: 'carb', baseGrams: 90, minGrams: 60, maxGrams: 140 },
      { foodId: 'raw-whole-egg', role: 'protein', baseGrams: 100, minGrams: 50, maxGrams: 150 },
      { foodId: 'soy-unsweetened-milk', role: 'protein', baseGrams: 350, minGrams: 250, maxGrams: 500 },
      { foodId: 'raw-tomato', role: 'veggie', baseGrams: 120 },
      { foodId: 'cond-olive-oil-spray', role: 'fat', baseGrams: 2 }
    ]
  }
];

const PRESET_FOOD_MAP: ReadonlyMap<string, PresetFoodItem> = new Map(
  PRESET_FOODS.map((food) => [food.id, food])
);

function roundOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

function roundToStep(value: number, step: number): number {
  return Math.round(value / step) * step;
}

function clampGrams(grams: number, minGrams?: number, maxGrams?: number): number {
  let result = grams;
  if (minGrams !== undefined) {
    result = Math.max(minGrams, result);
  }
  if (maxGrams !== undefined) {
    result = Math.min(maxGrams, result);
  }
  return result;
}

function formatGramsDesc(grams: number, food: PresetFoodItem): string {
  const numStr = Number.isInteger(grams) ? String(grams) : String(roundOneDecimal(grams));
  if (food.weightBasis === 'raw') {
    return `${numStr}g(生重)`;
  }
  return `${numStr}g`;
}

function computeIngredientGrams(
  recipe: IfbbPrepRecipe,
  params: {
    remainingProteinG: number;
    remainingCarbsG: number;
    remainingSodiumMg: number;
    scaleToGap: boolean;
  }
): { gramsList: number[]; sodiumTrimmed: boolean } {
  const { remainingProteinG, remainingCarbsG, remainingSodiumMg, scaleToGap } = params;

  if (!scaleToGap) {
    return {
      gramsList: recipe.ingredients.map((ing) => ing.baseGrams),
      sodiumTrimmed: false
    };
  }

  // 1. Protein scaling ratio across 'protein' role ingredients
  let baseProteinFromRole = 0;
  for (const ing of recipe.ingredients) {
    if (ing.role === 'protein') {
      const food = PRESET_FOOD_MAP.get(ing.foodId);
      if (food) {
        baseProteinFromRole += (food.proteinPer100g * ing.baseGrams) / 100;
      }
    }
  }
  const singleMealProteinTarget =
    remainingProteinG > 0 ? Math.min(Math.max(remainingProteinG, 25), 65) : 30;
  const proteinRatio =
    baseProteinFromRole > 0 ? singleMealProteinTarget / baseProteinFromRole : 1;

  // 2. Carb scaling ratio across 'carb' role ingredients
  let baseCarbsFromRole = 0;
  for (const ing of recipe.ingredients) {
    if (ing.role === 'carb') {
      const food = PRESET_FOOD_MAP.get(ing.foodId);
      if (food) {
        baseCarbsFromRole += (food.carbsPer100g * ing.baseGrams) / 100;
      }
    }
  }

  const useMinCarbs = remainingCarbsG <= 15;
  const singleMealCarbTarget =
    recipe.scenario === 'low_carb_cut'
      ? Math.min(Math.max(remainingCarbsG, 0), 20)
      : remainingCarbsG > 0
        ? Math.min(Math.max(remainingCarbsG, 20), 95)
        : 0;
  const carbRatio =
    baseCarbsFromRole > 0 ? singleMealCarbTarget / baseCarbsFromRole : 1;

  // 3. Apply scaling + sodium trimming
  let sodiumTrimmed = false;
  const gramsList = recipe.ingredients.map((ing) => {
    const food = PRESET_FOOD_MAP.get(ing.foodId);
    if (!food) return ing.baseGrams;

    if (ing.role === 'protein') {
      const scaled = roundToStep(ing.baseGrams * proteinRatio, 5);
      return clampGrams(scaled, ing.minGrams ?? 20, ing.maxGrams ?? ing.baseGrams * 1.6);
    }

    if (ing.role === 'carb') {
      if (useMinCarbs) {
        return ing.minGrams ?? roundToStep(ing.baseGrams * 0.5, 5);
      }
      const scaled = roundToStep(ing.baseGrams * carbRatio, 5);
      return clampGrams(scaled, ing.minGrams ?? 15, ing.maxGrams ?? ing.baseGrams * 1.6);
    }

    if (ing.role === 'seasoning' && remainingSodiumMg < 400 && food.sodiumPer100g >= 1000) {
      sodiumTrimmed = true;
      const halved = Math.max(0.5, roundToStep(ing.baseGrams * 0.5, 0.5));
      return halved;
    }

    return ing.baseGrams;
  });

  return { gramsList, sodiumTrimmed };
}

function scoreRecipePlan(
  recipe: IfbbPrepRecipe,
  totals: { proteinG: number; carbsG: number; fatG: number; sodiumMg: number },
  params: {
    remainingProteinG: number;
    remainingCarbsG: number;
    remainingFatG: number;
    remainingSodiumMg: number;
    scaleToGap: boolean;
  },
  sodiumTrimmed: boolean
): { matchScore: number; matchReason: string } {
  const { remainingProteinG, remainingCarbsG, remainingFatG, remainingSodiumMg, scaleToGap } =
    params;

  const targetP =
    remainingProteinG > 0 ? Math.min(Math.max(remainingProteinG, 25), 65) : 30;
  const targetC =
    remainingCarbsG > 0 ? Math.min(remainingCarbsG, 95) : 12;

  const proteinDiffRatio = Math.abs(totals.proteinG - targetP) / Math.max(targetP, 30);
  const proteinScore = 40 * Math.max(0, 1 - proteinDiffRatio);

  const carbDiffRatio = Math.abs(totals.carbsG - targetC) / Math.max(targetC, 35);
  let carbScore = 35 * Math.max(0, 1 - carbDiffRatio);
  if (remainingCarbsG <= 25 && recipe.scenario === 'low_carb_cut') {
    carbScore = Math.min(35, carbScore + 10);
  } else if (remainingCarbsG <= 25 && totals.carbsG > 45) {
    carbScore = Math.max(0, carbScore - 12);
  }

  let fatScore = 15;
  const fatLimit = remainingFatG > 0 ? Math.min(remainingFatG, 25) : 8;
  if (totals.fatG > fatLimit) {
    const excessRatio = (totals.fatG - fatLimit) / Math.max(fatLimit, 10);
    fatScore = Math.max(0, 15 * (1 - excessRatio));
  } else if (recipe.timingTag === 'post_workout' && totals.fatG <= 6) {
    fatScore = 15;
  }

  let sodiumScore = 10;
  if (remainingSodiumMg < totals.sodiumMg) {
    const overSodium = totals.sodiumMg - Math.max(0, remainingSodiumMg);
    sodiumScore = Math.max(0, 10 - (overSodium / 400) * 10);
  }

  const matchScore = Math.max(
    0,
    Math.min(100, Math.round(proteinScore + carbScore + fatScore + sodiumScore))
  );

  const fatDesc =
    totals.fatG <= 5
      ? `极低脂 ${totals.fatG}g`
      : `脂肪 ${totals.fatG}g`;

  let matchReason: string;
  if (sodiumTrimmed) {
    matchReason = `控钠减盐模式：钠仅 ${totals.sodiumMg}mg · 补蛋白 ${totals.proteinG}g · 碳水 ${totals.carbsG}g`;
  } else if (scaleToGap) {
    matchReason = `按今日缺口精算：补蛋白 ${totals.proteinG}g · 碳水 ${totals.carbsG}g · ${fatDesc}`;
  } else {
    const label = recipe.style === 'home_tasty' ? '家常均衡配比' : '标准备赛配比';
    matchReason = `${label}：蛋白 ${totals.proteinG}g · 碳水 ${totals.carbsG}g · ${fatDesc}`;
  }

  return { matchScore, matchReason };
}

export function recommendMealsForGap(params: {
  remainingProteinG: number;
  remainingCarbsG: number;
  remainingFatG: number;
  remainingSodiumMg: number;
  scenario: RecipeScenario;
  scaleToGap: boolean;
  styleFilter?: RecipeStyleFilter;
  excludeTags?: RecipeExcludeTag[];
  excludedRecipeIds?: string[];
}): RecommendedRecipePlan[] {
  const styleFilter = params.styleFilter ?? 'all';
  const excludeTags = params.excludeTags ?? [];
  const excludedIdSet = new Set(params.excludedRecipeIds ?? []);

  const candidates = IFBB_PREP_RECIPES.filter((recipe) => {
    if (params.scenario !== 'all' && recipe.scenario !== params.scenario) {
      return false;
    }
    if (styleFilter !== 'all' && recipe.style !== styleFilter) {
      return false;
    }
    if (excludedIdSet.size > 0 && excludedIdSet.has(recipe.id)) {
      return false;
    }
    if (
      excludeTags.length > 0 &&
      recipe.dietTags.some((tag) => excludeTags.includes(tag as RecipeExcludeTag))
    ) {
      return false;
    }
    return true;
  });

  const plans: RecommendedRecipePlan[] = candidates.map((recipe) => {
    const { gramsList, sodiumTrimmed } = computeIngredientGrams(recipe, params);

    const items: MealSubItem[] = [];
    let calories = 0;
    let proteinG = 0;
    let carbsG = 0;
    let fatG = 0;
    let fiberG = 0;
    let sodiumMg = 0;
    let potassiumMg = 0;

    for (let i = 0; i < recipe.ingredients.length; i += 1) {
      const ing = recipe.ingredients[i];
      const grams = gramsList[i];
      const food = PRESET_FOOD_MAP.get(ing.foodId);
      if (!food) {
        throw new Error(`Unknown preset foodId in IFBB recipe "${recipe.id}": ${ing.foodId}`);
      }
      const scaled = scalePresetFoodByGrams(food, grams);
      items.push({
        name: food.name,
        amountDesc: formatGramsDesc(grams, food),
        calories: scaled.calories,
        proteinG: scaled.proteinG,
        carbsG: scaled.carbsG,
        fatG: scaled.fatG,
        fiberG: scaled.fiberG,
        sodiumMg: scaled.sodiumMg,
        potassiumMg: scaled.potassiumMg
      });
      calories += scaled.calories;
      proteinG += scaled.proteinG;
      carbsG += scaled.carbsG;
      fatG += scaled.fatG;
      fiberG += scaled.fiberG;
      sodiumMg += scaled.sodiumMg;
      potassiumMg += scaled.potassiumMg;
    }

    const totals = {
      calories: Math.round(calories),
      proteinG: roundOneDecimal(proteinG),
      carbsG: roundOneDecimal(carbsG),
      fatG: roundOneDecimal(fatG),
      fiberG: roundOneDecimal(fiberG),
      sodiumMg: Math.round(sodiumMg),
      potassiumMg: Math.round(potassiumMg)
    };

    const { matchScore, matchReason } = scoreRecipePlan(recipe, totals, params, sodiumTrimmed);

    return {
      recipe,
      items,
      ...totals,
      matchScore,
      matchReason,
      isGapScaled: params.scaleToGap,
      sodiumTrimmed
    };
  });

  return plans.sort((a, b) => b.matchScore - a.matchScore);
}
