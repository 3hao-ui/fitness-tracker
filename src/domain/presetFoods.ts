export type FoodCategory =
  | '主食粗粮'
  | '肉蛋水产'
  | '豆奶制品'
  | '家常炒菜'
  | '蔬菜菌菇'
  | '水果坚果'
  | '快餐小吃饮品';

export const FOOD_CATEGORIES: FoodCategory[] = [
  '主食粗粮',
  '肉蛋水产',
  '豆奶制品',
  '家常炒菜',
  '蔬菜菌菇',
  '水果坚果',
  '快餐小吃饮品'
];

export interface PresetFoodItem {
  id: string;
  name: string;
  aliases?: string[];
  category: FoodCategory;
  defaultServingGrams: number;
  defaultServingLabel: string;
  caloriesPer100g: number;
  proteinPer100g: number;
  carbsPer100g: number;
  fatPer100g: number;
}

export interface ScaledFoodMacros {
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
}

export const PRESET_FOODS: PresetFoodItem[] = [
  // ===================== 主食粗粮 (22) =====================
  {
    id: 'staple-white-rice',
    name: '米饭',
    aliases: ['大米饭', '白米饭', '蒸米饭'],
    category: '主食粗粮',
    defaultServingGrams: 150,
    defaultServingLabel: '1小碗',
    caloriesPer100g: 116,
    proteinPer100g: 2.6,
    carbsPer100g: 25.9,
    fatPer100g: 0.3
  },
  {
    id: 'staple-brown-rice',
    name: '糙米饭',
    aliases: ['杂粮饭', '粗粮饭', '黑米糙米饭'],
    category: '主食粗粮',
    defaultServingGrams: 150,
    defaultServingLabel: '1小碗',
    caloriesPer100g: 111,
    proteinPer100g: 2.6,
    carbsPer100g: 23.0,
    fatPer100g: 0.9
  },
  {
    id: 'staple-dry-oats',
    name: '燕麦片(干)',
    aliases: ['即食燕麦', '纯燕麦片', '生燕麦'],
    category: '主食粗粮',
    defaultServingGrams: 40,
    defaultServingLabel: '约4勺',
    caloriesPer100g: 377,
    proteinPer100g: 13.7,
    carbsPer100g: 66.9,
    fatPer100g: 6.7
  },
  {
    id: 'staple-oatmeal-porridge',
    name: '即食燕麦粥',
    aliases: ['燕麦粥', '牛奶燕麦粥'],
    category: '主食粗粮',
    defaultServingGrams: 250,
    defaultServingLabel: '1碗',
    caloriesPer100g: 68,
    proteinPer100g: 2.4,
    carbsPer100g: 12.0,
    fatPer100g: 1.4
  },
  {
    id: 'staple-steamed-bun',
    name: '白馒头',
    aliases: ['馒头', '戗面馒头', '北方大馒头'],
    category: '主食粗粮',
    defaultServingGrams: 100,
    defaultServingLabel: '1个(中等)',
    caloriesPer100g: 223,
    proteinPer100g: 7.0,
    carbsPer100g: 47.0,
    fatPer100g: 1.1
  },
  {
    id: 'staple-wholewheat-bun',
    name: '全麦馒头',
    aliases: ['杂粮馒头', '黑全麦馒头'],
    category: '主食粗粮',
    defaultServingGrams: 100,
    defaultServingLabel: '1个',
    caloriesPer100g: 210,
    proteinPer100g: 8.5,
    carbsPer100g: 42.5,
    fatPer100g: 1.3
  },
  {
    id: 'staple-wholewheat-bread',
    name: '全麦面包',
    aliases: ['全麦吐司', '黑麦面包'],
    category: '主食粗粮',
    defaultServingGrams: 60,
    defaultServingLabel: '2片',
    caloriesPer100g: 246,
    proteinPer100g: 9.5,
    carbsPer100g: 44.0,
    fatPer100g: 3.2
  },
  {
    id: 'staple-toast-bread',
    name: '吐司面包',
    aliases: ['白吐司', '切片面包', '牛奶吐司'],
    category: '主食粗粮',
    defaultServingGrams: 60,
    defaultServingLabel: '2片',
    caloriesPer100g: 266,
    proteinPer100g: 8.3,
    carbsPer100g: 49.5,
    fatPer100g: 3.8
  },
  {
    id: 'staple-steamed-sweet-potato',
    name: '蒸红薯',
    aliases: ['烤红薯', '地瓜', '番薯', '蜜薯'],
    category: '主食粗粮',
    defaultServingGrams: 150,
    defaultServingLabel: '1个(中等)',
    caloriesPer100g: 86,
    proteinPer100g: 1.6,
    carbsPer100g: 20.1,
    fatPer100g: 0.2
  },
  {
    id: 'staple-steamed-purple-potato',
    name: '蒸紫薯',
    aliases: ['紫地瓜', '烤紫薯'],
    category: '主食粗粮',
    defaultServingGrams: 150,
    defaultServingLabel: '1个(中等)',
    caloriesPer100g: 82,
    proteinPer100g: 1.8,
    carbsPer100g: 18.8,
    fatPer100g: 0.2
  },
  {
    id: 'staple-sweet-corn',
    name: '甜玉米(熟)',
    aliases: ['煮玉米', '水果玉米', '玉米棒'],
    category: '主食粗粮',
    defaultServingGrams: 160,
    defaultServingLabel: '1根(可食部)',
    caloriesPer100g: 112,
    proteinPer100g: 4.0,
    carbsPer100g: 22.8,
    fatPer100g: 1.2
  },
  {
    id: 'staple-boiled-noodles',
    name: '煮面条',
    aliases: ['挂面', '阳春面', '清汤面'],
    category: '主食粗粮',
    defaultServingGrams: 200,
    defaultServingLabel: '1碗(熟重)',
    caloriesPer100g: 110,
    proteinPer100g: 3.5,
    carbsPer100g: 23.0,
    fatPer100g: 0.5
  },
  {
    id: 'staple-buckwheat-noodles',
    name: '荞麦面(熟)',
    aliases: ['黑荞麦面', '荞麦冷面'],
    category: '主食粗粮',
    defaultServingGrams: 200,
    defaultServingLabel: '1碗(熟重)',
    caloriesPer100g: 103,
    proteinPer100g: 4.6,
    carbsPer100g: 21.0,
    fatPer100g: 0.4
  },
  {
    id: 'staple-rice-noodles',
    name: '米粉(煮)',
    aliases: ['米线', '河粉', '桂林米粉'],
    category: '主食粗粮',
    defaultServingGrams: 220,
    defaultServingLabel: '1碗(熟重)',
    caloriesPer100g: 109,
    proteinPer100g: 1.8,
    carbsPer100g: 24.9,
    fatPer100g: 0.2
  },
  {
    id: 'staple-pork-cabbage-dumplings',
    name: '猪肉白菜水饺',
    aliases: ['水饺', '饺子', '速冻水饺'],
    category: '主食粗粮',
    defaultServingGrams: 200,
    defaultServingLabel: '约10个',
    caloriesPer100g: 218,
    proteinPer100g: 8.4,
    carbsPer100g: 27.5,
    fatPer100g: 8.2
  },
  {
    id: 'staple-beef-dumplings',
    name: '牛肉水饺',
    aliases: ['牛肉饺子', '牛肉胡萝卜水饺'],
    category: '主食粗粮',
    defaultServingGrams: 200,
    defaultServingLabel: '约10个',
    caloriesPer100g: 206,
    proteinPer100g: 9.6,
    carbsPer100g: 26.8,
    fatPer100g: 6.6
  },
  {
    id: 'staple-pork-bun',
    name: '鲜肉大包',
    aliases: ['肉包', '肉包子', '猪肉大葱包'],
    category: '主食粗粮',
    defaultServingGrams: 110,
    defaultServingLabel: '1个',
    caloriesPer100g: 227,
    proteinPer100g: 7.9,
    carbsPer100g: 34.5,
    fatPer100g: 6.4
  },
  {
    id: 'staple-veggie-bun',
    name: '菜包',
    aliases: ['素包子', '青菜香菇包', '香菇青菜包'],
    category: '主食粗粮',
    defaultServingGrams: 100,
    defaultServingLabel: '1个',
    caloriesPer100g: 186,
    proteinPer100g: 5.5,
    carbsPer100g: 34.8,
    fatPer100g: 2.8
  },
  {
    id: 'staple-xiaolongbao',
    name: '小笼包',
    aliases: ['汤包', '鲜肉小笼包', '灌汤包'],
    category: '主食粗粮',
    defaultServingGrams: 150,
    defaultServingLabel: '1笼(约6个)',
    caloriesPer100g: 239,
    proteinPer100g: 8.2,
    carbsPer100g: 31.0,
    fatPer100g: 9.1
  },
  {
    id: 'staple-youtiao',
    name: '油条',
    aliases: ['大油条', '炸油条'],
    category: '主食粗粮',
    defaultServingGrams: 75,
    defaultServingLabel: '1根',
    caloriesPer100g: 388,
    proteinPer100g: 6.9,
    carbsPer100g: 51.0,
    fatPer100g: 17.6
  },
  {
    id: 'staple-shouzhuabing',
    name: '手抓饼',
    aliases: ['台湾手抓饼', '原味手抓饼'],
    category: '主食粗粮',
    defaultServingGrams: 130,
    defaultServingLabel: '1张',
    caloriesPer100g: 318,
    proteinPer100g: 7.5,
    carbsPer100g: 41.2,
    fatPer100g: 13.8
  },
  {
    id: 'staple-jianbing',
    name: '煎饼果子',
    aliases: ['杂粮煎饼', '山东煎饼'],
    category: '主食粗粮',
    defaultServingGrams: 240,
    defaultServingLabel: '1套',
    caloriesPer100g: 245,
    proteinPer100g: 8.2,
    carbsPer100g: 32.5,
    fatPer100g: 9.2
  },

  // ===================== 肉蛋水产 (22) =====================
  {
    id: 'protein-boiled-egg',
    name: '水煮鸡蛋',
    aliases: ['鸡蛋', '白煮蛋', '煮蛋'],
    category: '肉蛋水产',
    defaultServingGrams: 50,
    defaultServingLabel: '1个(去壳)',
    caloriesPer100g: 144,
    proteinPer100g: 13.3,
    carbsPer100g: 1.1,
    fatPer100g: 9.5
  },
  {
    id: 'protein-egg-white',
    name: '鸡蛋清(蛋白)',
    aliases: ['鸡蛋白', '蛋清'],
    category: '肉蛋水产',
    defaultServingGrams: 35,
    defaultServingLabel: '1个蛋白',
    caloriesPer100g: 52,
    proteinPer100g: 11.6,
    carbsPer100g: 0.8,
    fatPer100g: 0.1
  },
  {
    id: 'protein-fried-egg',
    name: '煎荷包蛋',
    aliases: ['煎蛋', '荷包蛋', '太阳蛋'],
    category: '肉蛋水产',
    defaultServingGrams: 55,
    defaultServingLabel: '1个',
    caloriesPer100g: 196,
    proteinPer100g: 12.6,
    carbsPer100g: 1.2,
    fatPer100g: 15.6
  },
  {
    id: 'protein-tea-egg',
    name: '茶叶蛋',
    aliases: ['卤蛋', '五香茶叶蛋', '乡巴佬卤蛋'],
    category: '肉蛋水产',
    defaultServingGrams: 50,
    defaultServingLabel: '1个(去壳)',
    caloriesPer100g: 151,
    proteinPer100g: 13.0,
    carbsPer100g: 1.5,
    fatPer100g: 10.2
  },
  {
    id: 'protein-boiled-chicken-breast',
    name: '水煮鸡胸肉',
    aliases: ['鸡胸肉', '即食鸡胸肉', '鸡小胸'],
    category: '肉蛋水产',
    defaultServingGrams: 120,
    defaultServingLabel: '1块',
    caloriesPer100g: 133,
    proteinPer100g: 24.6,
    carbsPer100g: 1.2,
    fatPer100g: 2.8
  },
  {
    id: 'protein-pan-seared-chicken-breast',
    name: '香煎鸡胸肉',
    aliases: ['煎鸡胸肉', '黑椒鸡胸肉'],
    category: '肉蛋水产',
    defaultServingGrams: 120,
    defaultServingLabel: '1块',
    caloriesPer100g: 165,
    proteinPer100g: 26.0,
    carbsPer100g: 1.5,
    fatPer100g: 5.8
  },
  {
    id: 'protein-skinless-chicken-thigh',
    name: '去皮鸡腿肉',
    aliases: ['鸡腿肉', '去皮琵琶腿', '卤鸡腿去皮'],
    category: '肉蛋水产',
    defaultServingGrams: 130,
    defaultServingLabel: '1只(可食部)',
    caloriesPer100g: 146,
    proteinPer100g: 20.8,
    carbsPer100g: 0.5,
    fatPer100g: 6.5
  },
  {
    id: 'protein-orleans-chicken-leg',
    name: '奥尔良烤鸡腿',
    aliases: ['新奥尔良烤鸡腿', '烤鸡腿'],
    category: '肉蛋水产',
    defaultServingGrams: 150,
    defaultServingLabel: '1只(可食部)',
    caloriesPer100g: 215,
    proteinPer100g: 19.5,
    carbsPer100g: 6.2,
    fatPer100g: 12.4
  },
  {
    id: 'protein-pork-tenderloin',
    name: '猪里脊(瘦肉)',
    aliases: ['瘦猪肉', '猪瘦肉', '猪通脊'],
    category: '肉蛋水产',
    defaultServingGrams: 100,
    defaultServingLabel: '约1掌心',
    caloriesPer100g: 143,
    proteinPer100g: 20.2,
    carbsPer100g: 1.5,
    fatPer100g: 6.2
  },
  {
    id: 'protein-pork-belly',
    name: '猪五花肉',
    aliases: ['五花肉', '烤五花肉'],
    category: '肉蛋水产',
    defaultServingGrams: 100,
    defaultServingLabel: '1份',
    caloriesPer100g: 395,
    proteinPer100g: 13.2,
    carbsPer100g: 1.0,
    fatPer100g: 37.0
  },
  {
    id: 'protein-braised-pork-knuckle',
    name: '卤猪肘',
    aliases: ['酱肘子', '猪肘子', '肘花'],
    category: '肉蛋水产',
    defaultServingGrams: 100,
    defaultServingLabel: '约5片',
    caloriesPer100g: 268,
    proteinPer100g: 18.8,
    carbsPer100g: 2.0,
    fatPer100g: 20.5
  },
  {
    id: 'protein-lean-beef',
    name: '瘦牛肉(牛霖)',
    aliases: ['瘦牛肉', '牛里脊', '牛排'],
    category: '肉蛋水产',
    defaultServingGrams: 120,
    defaultServingLabel: '1份',
    caloriesPer100g: 125,
    proteinPer100g: 21.8,
    carbsPer100g: 0.8,
    fatPer100g: 3.6
  },
  {
    id: 'protein-braised-beef-shank',
    name: '卤牛腱子',
    aliases: ['酱牛肉', '卤牛肉', '五香牛肉'],
    category: '肉蛋水产',
    defaultServingGrams: 100,
    defaultServingLabel: '约6片',
    caloriesPer100g: 168,
    proteinPer100g: 26.5,
    carbsPer100g: 2.4,
    fatPer100g: 5.4
  },
  {
    id: 'protein-beef-rolls',
    name: '肥牛卷',
    aliases: ['火锅肥牛', '雪花肥牛', '涮肥牛'],
    category: '肉蛋水产',
    defaultServingGrams: 120,
    defaultServingLabel: '半盘',
    caloriesPer100g: 274,
    proteinPer100g: 17.2,
    carbsPer100g: 0.6,
    fatPer100g: 22.5
  },
  {
    id: 'protein-lamb-slices',
    name: '羊肉片',
    aliases: ['涮羊肉', '肥羊卷', '火锅羊肉'],
    category: '肉蛋水产',
    defaultServingGrams: 120,
    defaultServingLabel: '半盘',
    caloriesPer100g: 245,
    proteinPer100g: 18.4,
    carbsPer100g: 0.8,
    fatPer100g: 18.6
  },
  {
    id: 'protein-salmon',
    name: '香煎三文鱼',
    aliases: ['三文鱼', '三文鱼排', '刺身三文鱼'],
    category: '肉蛋水产',
    defaultServingGrams: 120,
    defaultServingLabel: '1块',
    caloriesPer100g: 208,
    proteinPer100g: 20.4,
    carbsPer100g: 0.0,
    fatPer100g: 13.4
  },
  {
    id: 'protein-steamed-sea-bass',
    name: '清蒸鲈鱼',
    aliases: ['鲈鱼', '海鲈鱼'],
    category: '肉蛋水产',
    defaultServingGrams: 150,
    defaultServingLabel: '半条(可食部)',
    caloriesPer100g: 105,
    proteinPer100g: 18.6,
    carbsPer100g: 0.5,
    fatPer100g: 3.1
  },
  {
    id: 'protein-poached-shrimp',
    name: '白灼基围虾',
    aliases: ['基围虾', '鲜虾', '虾仁', '水煮虾'],
    category: '肉蛋水产',
    defaultServingGrams: 120,
    defaultServingLabel: '约10只(去壳)',
    caloriesPer100g: 93,
    proteinPer100g: 18.6,
    carbsPer100g: 1.2,
    fatPer100g: 1.1
  },
  {
    id: 'protein-basa-fish',
    name: '龙利鱼/巴沙鱼',
    aliases: ['龙利鱼柳', '巴沙鱼柳', '无刺鱼柳'],
    category: '肉蛋水产',
    defaultServingGrams: 150,
    defaultServingLabel: '1片',
    caloriesPer100g: 88,
    proteinPer100g: 16.5,
    carbsPer100g: 0.5,
    fatPer100g: 2.0
  },
  {
    id: 'protein-canned-tuna',
    name: '金枪鱼罐头(水浸)',
    aliases: ['吞拿鱼', '泉水金枪鱼', '水浸金枪鱼'],
    category: '肉蛋水产',
    defaultServingGrams: 100,
    defaultServingLabel: '1小罐(沥干)',
    caloriesPer100g: 108,
    proteinPer100g: 23.6,
    carbsPer100g: 0.2,
    fatPer100g: 1.0
  },
  {
    id: 'protein-duck-breast',
    name: '鸭胸肉',
    aliases: ['去皮鸭胸', '烟熏鸭胸肉'],
    category: '肉蛋水产',
    defaultServingGrams: 120,
    defaultServingLabel: '1份',
    caloriesPer100g: 140,
    proteinPer100g: 20.0,
    carbsPer100g: 1.0,
    fatPer100g: 6.0
  },
  {
    id: 'protein-luncheon-meat',
    name: '午餐肉',
    aliases: ['火腿午餐肉', '梅林午餐肉'],
    category: '肉蛋水产',
    defaultServingGrams: 80,
    defaultServingLabel: '2厚片',
    caloriesPer100g: 236,
    proteinPer100g: 12.4,
    carbsPer100g: 7.6,
    fatPer100g: 17.5
  },

  // ===================== 豆奶制品 (14) =====================
  {
    id: 'dairy-whole-milk',
    name: '全脂纯牛奶',
    aliases: ['纯牛奶', '鲜牛奶', '牛奶'],
    category: '豆奶制品',
    defaultServingGrams: 250,
    defaultServingLabel: '1盒(250ml)',
    caloriesPer100g: 65,
    proteinPer100g: 3.3,
    carbsPer100g: 4.8,
    fatPer100g: 3.6
  },
  {
    id: 'dairy-skim-milk',
    name: '脱脂牛奶',
    aliases: ['0脂牛奶', '脱脂纯奶'],
    category: '豆奶制品',
    defaultServingGrams: 250,
    defaultServingLabel: '1盒(250ml)',
    caloriesPer100g: 35,
    proteinPer100g: 3.4,
    carbsPer100g: 5.0,
    fatPer100g: 0.1
  },
  {
    id: 'dairy-greek-yogurt',
    name: '无糖希腊酸奶',
    aliases: ['希腊酸奶', '0蔗糖酸奶', '无糖酸奶'],
    category: '豆奶制品',
    defaultServingGrams: 120,
    defaultServingLabel: '1小杯',
    caloriesPer100g: 68,
    proteinPer100g: 8.5,
    carbsPer100g: 4.2,
    fatPer100g: 1.8
  },
  {
    id: 'dairy-plain-yogurt',
    name: '原味风味酸奶',
    aliases: ['酸奶', '老酸奶', '风味发酵乳'],
    category: '豆奶制品',
    defaultServingGrams: 150,
    defaultServingLabel: '1杯',
    caloriesPer100g: 88,
    proteinPer100g: 3.0,
    carbsPer100g: 12.2,
    fatPer100g: 3.0
  },
  {
    id: 'dairy-whey-protein',
    name: '乳清蛋白粉',
    aliases: ['蛋白粉', '分离乳清蛋白', '健身蛋白粉'],
    category: '豆奶制品',
    defaultServingGrams: 30,
    defaultServingLabel: '1勺',
    caloriesPer100g: 385,
    proteinPer100g: 78.0,
    carbsPer100g: 7.5,
    fatPer100g: 4.5
  },
  {
    id: 'dairy-plant-protein',
    name: '植物蛋白粉',
    aliases: ['大豆蛋白粉', '豌豆蛋白粉'],
    category: '豆奶制品',
    defaultServingGrams: 30,
    defaultServingLabel: '1勺',
    caloriesPer100g: 375,
    proteinPer100g: 75.0,
    carbsPer100g: 8.0,
    fatPer100g: 4.0
  },
  {
    id: 'soy-firm-tofu',
    name: '北豆腐(老豆腐)',
    aliases: ['老豆腐', '卤水豆腐', '豆腐'],
    category: '豆奶制品',
    defaultServingGrams: 150,
    defaultServingLabel: '半盒',
    caloriesPer100g: 98,
    proteinPer100g: 12.2,
    carbsPer100g: 1.5,
    fatPer100g: 4.8
  },
  {
    id: 'soy-silken-tofu',
    name: '嫩豆腐(内酯豆腐)',
    aliases: ['内酯豆腐', '南豆腐', '水豆腐'],
    category: '豆奶制品',
    defaultServingGrams: 150,
    defaultServingLabel: '半盒',
    caloriesPer100g: 55,
    proteinPer100g: 5.0,
    carbsPer100g: 2.8,
    fatPer100g: 2.5
  },
  {
    id: 'soy-unsweetened-milk',
    name: '无糖豆浆',
    aliases: ['纯豆浆', '豆浆', '现磨豆浆'],
    category: '豆奶制品',
    defaultServingGrams: 300,
    defaultServingLabel: '1杯(300ml)',
    caloriesPer100g: 31,
    proteinPer100g: 3.0,
    carbsPer100g: 1.2,
    fatPer100g: 1.6
  },
  {
    id: 'soy-spiced-tofu-dry',
    name: '香干/卤豆干',
    aliases: ['五香豆干', '豆腐干', '豆干'],
    category: '豆奶制品',
    defaultServingGrams: 80,
    defaultServingLabel: '2小块',
    caloriesPer100g: 147,
    proteinPer100g: 16.2,
    carbsPer100g: 6.8,
    fatPer100g: 6.0
  },
  {
    id: 'soy-dried-yuba',
    name: '腐竹(干)',
    aliases: ['干腐竹', '豆筋'],
    category: '豆奶制品',
    defaultServingGrams: 30,
    defaultServingLabel: '1小把(干重)',
    caloriesPer100g: 459,
    proteinPer100g: 44.6,
    carbsPer100g: 22.3,
    fatPer100g: 21.7
  },
  {
    id: 'soy-tofu-skin',
    name: '千张/豆腐皮',
    aliases: ['百叶', '干豆腐', '豆腐丝'],
    category: '豆奶制品',
    defaultServingGrams: 100,
    defaultServingLabel: '2张',
    caloriesPer100g: 244,
    proteinPer100g: 24.5,
    carbsPer100g: 9.8,
    fatPer100g: 11.9
  },
  {
    id: 'dairy-cheddar-slice',
    name: '奶酪片(切达)',
    aliases: ['芝士片', '切达干酪', '奶酪'],
    category: '豆奶制品',
    defaultServingGrams: 20,
    defaultServingLabel: '1片',
    caloriesPer100g: 328,
    proteinPer100g: 20.5,
    carbsPer100g: 4.0,
    fatPer100g: 25.5
  },
  {
    id: 'soy-edamame',
    name: '毛豆(熟)',
    aliases: ['水煮毛豆', '盐水毛豆', '青豆'],
    category: '豆奶制品',
    defaultServingGrams: 100,
    defaultServingLabel: '1小碗(去壳)',
    caloriesPer100g: 125,
    proteinPer100g: 11.9,
    carbsPer100g: 8.9,
    fatPer100g: 5.0
  },

  // ===================== 家常炒菜 (24) =====================
  {
    id: 'dish-tomato-egg-light',
    name: '番茄炒蛋(少油)',
    aliases: ['西红柿炒鸡蛋', '西红柿炒蛋', '家常番茄炒蛋'],
    category: '家常炒菜',
    defaultServingGrams: 200,
    defaultServingLabel: '1盘',
    caloriesPer100g: 92,
    proteinPer100g: 5.2,
    carbsPer100g: 5.8,
    fatPer100g: 5.3
  },
  {
    id: 'dish-tomato-egg-restaurant',
    name: '番茄炒蛋(餐馆)',
    aliases: ['西红柿炒鸡蛋外食', '食堂番茄炒蛋', '外食番茄炒蛋'],
    category: '家常炒菜',
    defaultServingGrams: 200,
    defaultServingLabel: '1盘',
    caloriesPer100g: 148,
    proteinPer100g: 5.0,
    carbsPer100g: 8.2,
    fatPer100g: 10.6
  },
  {
    id: 'dish-pepper-shredded-pork',
    name: '青椒肉丝',
    aliases: ['青椒炒肉', '辣椒炒肉'],
    category: '家常炒菜',
    defaultServingGrams: 180,
    defaultServingLabel: '1盘',
    caloriesPer100g: 152,
    proteinPer100g: 11.5,
    carbsPer100g: 5.6,
    fatPer100g: 9.4
  },
  {
    id: 'dish-yuxiang-shredded-pork',
    name: '鱼香肉丝',
    aliases: ['川味鱼香肉丝'],
    category: '家常炒菜',
    defaultServingGrams: 200,
    defaultServingLabel: '1盘',
    caloriesPer100g: 185,
    proteinPer100g: 9.2,
    carbsPer100g: 11.8,
    fatPer100g: 11.2
  },
  {
    id: 'dish-kung-pao-chicken',
    name: '宫保鸡丁',
    aliases: ['宫爆鸡丁'],
    category: '家常炒菜',
    defaultServingGrams: 200,
    defaultServingLabel: '1盘',
    caloriesPer100g: 196,
    proteinPer100g: 13.4,
    carbsPer100g: 10.5,
    fatPer100g: 11.2
  },
  {
    id: 'dish-braised-pork-belly',
    name: '红烧肉',
    aliases: ['本帮红烧肉', '东坡肉', '毛氏红烧肉'],
    category: '家常炒菜',
    defaultServingGrams: 120,
    defaultServingLabel: '约4块',
    caloriesPer100g: 382,
    proteinPer100g: 13.6,
    carbsPer100g: 8.4,
    fatPer100g: 32.8
  },
  {
    id: 'dish-stir-fried-greens',
    name: '清炒时蔬',
    aliases: ['炒青菜', '蒜蓉青菜', '清炒油菜', '炒小白菜'],
    category: '家常炒菜',
    defaultServingGrams: 200,
    defaultServingLabel: '1盘',
    caloriesPer100g: 58,
    proteinPer100g: 2.0,
    carbsPer100g: 3.8,
    fatPer100g: 3.9
  },
  {
    id: 'dish-sour-spicy-potato',
    name: '酸辣土豆丝',
    aliases: ['醋溜土豆丝', '清炒土豆丝'],
    category: '家常炒菜',
    defaultServingGrams: 200,
    defaultServingLabel: '1盘',
    caloriesPer100g: 118,
    proteinPer100g: 2.1,
    carbsPer100g: 15.8,
    fatPer100g: 5.2
  },
  {
    id: 'dish-mapo-tofu',
    name: '麻婆豆腐',
    aliases: ['川味麻婆豆腐', '红烧豆腐'],
    category: '家常炒菜',
    defaultServingGrams: 200,
    defaultServingLabel: '1盘',
    caloriesPer100g: 134,
    proteinPer100g: 8.4,
    carbsPer100g: 5.6,
    fatPer100g: 8.8
  },
  {
    id: 'dish-garlic-broccoli',
    name: '蒜蓉西兰花',
    aliases: ['清炒西兰花', '白灼西兰花'],
    category: '家常炒菜',
    defaultServingGrams: 200,
    defaultServingLabel: '1盘',
    caloriesPer100g: 62,
    proteinPer100g: 3.5,
    carbsPer100g: 4.5,
    fatPer100g: 3.4
  },
  {
    id: 'dish-seaweed-egg-soup',
    name: '紫菜蛋花汤',
    aliases: ['蛋花汤', '紫菜汤'],
    category: '家常炒菜',
    defaultServingGrams: 250,
    defaultServingLabel: '1碗',
    caloriesPer100g: 28,
    proteinPer100g: 2.1,
    carbsPer100g: 1.5,
    fatPer100g: 1.5
  },
  {
    id: 'dish-tomato-beef-brisket',
    name: '西红柿炖牛腩',
    aliases: ['番茄牛腩', '番茄炖牛腩'],
    category: '家常炒菜',
    defaultServingGrams: 220,
    defaultServingLabel: '1碗',
    caloriesPer100g: 146,
    proteinPer100g: 13.2,
    carbsPer100g: 5.4,
    fatPer100g: 8.0
  },
  {
    id: 'dish-steamed-turbot',
    name: '清蒸多宝鱼',
    aliases: ['多宝鱼', '清蒸鱼'],
    category: '家常炒菜',
    defaultServingGrams: 180,
    defaultServingLabel: '半条(可食部)',
    caloriesPer100g: 112,
    proteinPer100g: 17.8,
    carbsPer100g: 1.2,
    fatPer100g: 4.0
  },
  {
    id: 'dish-poached-king-prawns',
    name: '白灼大虾',
    aliases: ['盐水大虾', '清蒸大虾'],
    category: '家常炒菜',
    defaultServingGrams: 150,
    defaultServingLabel: '约8只(去壳)',
    caloriesPer100g: 96,
    proteinPer100g: 18.8,
    carbsPer100g: 1.4,
    fatPer100g: 1.3
  },
  {
    id: 'dish-huangmenji',
    name: '黄焖鸡',
    aliases: ['黄焖鸡块', '黄焖鸡米饭配菜'],
    category: '家常炒菜',
    defaultServingGrams: 220,
    defaultServingLabel: '1小份(不含饭)',
    caloriesPer100g: 165,
    proteinPer100g: 14.8,
    carbsPer100g: 5.8,
    fatPer100g: 9.2
  },
  {
    id: 'dish-stir-fried-beef',
    name: '小炒黄牛肉',
    aliases: ['湘味小炒黄牛肉', '野山椒炒牛肉'],
    category: '家常炒菜',
    defaultServingGrams: 180,
    defaultServingLabel: '1盘',
    caloriesPer100g: 162,
    proteinPer100g: 16.5,
    carbsPer100g: 4.6,
    fatPer100g: 8.6
  },
  {
    id: 'dish-disanxian',
    name: '地三鲜',
    aliases: ['东北地三鲜', '烧茄子土豆青椒'],
    category: '家常炒菜',
    defaultServingGrams: 200,
    defaultServingLabel: '1盘',
    caloriesPer100g: 178,
    proteinPer100g: 2.4,
    carbsPer100g: 14.8,
    fatPer100g: 12.2
  },
  {
    id: 'dish-dry-fried-green-beans',
    name: '干煸四季豆',
    aliases: ['干煸豆角', '榄菜四季豆'],
    category: '家常炒菜',
    defaultServingGrams: 180,
    defaultServingLabel: '1盘',
    caloriesPer100g: 142,
    proteinPer100g: 3.2,
    carbsPer100g: 8.6,
    fatPer100g: 10.6
  },
  {
    id: 'dish-twice-cooked-pork',
    name: '回锅肉',
    aliases: ['川味回锅肉', '蒜苗回锅肉'],
    category: '家常炒菜',
    defaultServingGrams: 150,
    defaultServingLabel: '1盘',
    caloriesPer100g: 315,
    proteinPer100g: 12.8,
    carbsPer100g: 6.4,
    fatPer100g: 26.5
  },
  {
    id: 'dish-scallion-lamb',
    name: '葱爆羊肉',
    aliases: ['大葱炒羊肉', '孜然羊肉'],
    category: '家常炒菜',
    defaultServingGrams: 180,
    defaultServingLabel: '1盘',
    caloriesPer100g: 210,
    proteinPer100g: 15.8,
    carbsPer100g: 4.5,
    fatPer100g: 14.2
  },
  {
    id: 'dish-sweet-sour-ribs',
    name: '糖醋排骨',
    aliases: ['红烧排骨', '糖醋小排'],
    category: '家常炒菜',
    defaultServingGrams: 160,
    defaultServingLabel: '约6块(可食部)',
    caloriesPer100g: 295,
    proteinPer100g: 15.2,
    carbsPer100g: 14.5,
    fatPer100g: 19.6
  },
  {
    id: 'dish-koushuiji',
    name: '口水鸡',
    aliases: ['红油口水鸡', '川味凉拌鸡'],
    category: '家常炒菜',
    defaultServingGrams: 180,
    defaultServingLabel: '1份',
    caloriesPer100g: 205,
    proteinPer100g: 17.4,
    carbsPer100g: 3.8,
    fatPer100g: 13.4
  },
  {
    id: 'dish-century-egg-congee',
    name: '皮蛋瘦肉粥',
    aliases: ['广式皮蛋瘦肉粥', '咸粥'],
    category: '家常炒菜',
    defaultServingGrams: 300,
    defaultServingLabel: '1大碗',
    caloriesPer100g: 58,
    proteinPer100g: 3.2,
    carbsPer100g: 8.6,
    fatPer100g: 1.2
  },
  {
    id: 'dish-egg-fried-rice',
    name: '蛋炒饭',
    aliases: ['扬州炒饭', '黄金蛋炒饭', '炒饭'],
    category: '家常炒菜',
    defaultServingGrams: 250,
    defaultServingLabel: '1碗',
    caloriesPer100g: 178,
    proteinPer100g: 5.4,
    carbsPer100g: 24.8,
    fatPer100g: 6.2
  },

  // ===================== 蔬菜菌菇 (16) =====================
  {
    id: 'veg-broccoli',
    name: '西兰花',
    aliases: ['绿菜花', '水煮西兰花'],
    category: '蔬菜菌菇',
    defaultServingGrams: 150,
    defaultServingLabel: '1小碗',
    caloriesPer100g: 34,
    proteinPer100g: 4.1,
    carbsPer100g: 4.3,
    fatPer100g: 0.4
  },
  {
    id: 'veg-spinach',
    name: '菠菜',
    aliases: ['水煮菠菜', '白灼菠菜'],
    category: '蔬菜菌菇',
    defaultServingGrams: 150,
    defaultServingLabel: '1小把',
    caloriesPer100g: 28,
    proteinPer100g: 2.6,
    carbsPer100g: 4.5,
    fatPer100g: 0.3
  },
  {
    id: 'veg-lettuce',
    name: '生菜',
    aliases: ['结球生菜', '罗马生菜', '西生菜'],
    category: '蔬菜菌菇',
    defaultServingGrams: 120,
    defaultServingLabel: '约4片叶',
    caloriesPer100g: 16,
    proteinPer100g: 1.3,
    carbsPer100g: 2.2,
    fatPer100g: 0.2
  },
  {
    id: 'veg-cucumber',
    name: '黄瓜',
    aliases: ['青瓜', '水果黄瓜', '旱黄瓜'],
    category: '蔬菜菌菇',
    defaultServingGrams: 150,
    defaultServingLabel: '1根(中等)',
    caloriesPer100g: 16,
    proteinPer100g: 0.8,
    carbsPer100g: 2.9,
    fatPer100g: 0.2
  },
  {
    id: 'veg-tomato',
    name: '西红柿(大番茄)',
    aliases: ['番茄', '大番茄', '普罗旺斯西红柿'],
    category: '蔬菜菌菇',
    defaultServingGrams: 150,
    defaultServingLabel: '1个(中等)',
    caloriesPer100g: 20,
    proteinPer100g: 0.9,
    carbsPer100g: 4.0,
    fatPer100g: 0.2
  },
  {
    id: 'veg-cherry-tomato',
    name: '圣女果',
    aliases: ['小番茄', '樱桃番茄', '千禧果'],
    category: '蔬菜菌菇',
    defaultServingGrams: 120,
    defaultServingLabel: '约10颗',
    caloriesPer100g: 25,
    proteinPer100g: 1.0,
    carbsPer100g: 5.2,
    fatPer100g: 0.2
  },
  {
    id: 'veg-carrot',
    name: '胡萝卜',
    aliases: ['红萝卜', '水果胡萝卜'],
    category: '蔬菜菌菇',
    defaultServingGrams: 100,
    defaultServingLabel: '半根',
    caloriesPer100g: 39,
    proteinPer100g: 1.0,
    carbsPer100g: 8.8,
    fatPer100g: 0.2
  },
  {
    id: 'veg-enoki-mushroom',
    name: '金针菇',
    aliases: ['鲜金针菇', '水煮金针菇'],
    category: '蔬菜菌菇',
    defaultServingGrams: 100,
    defaultServingLabel: '1小把',
    caloriesPer100g: 32,
    proteinPer100g: 2.4,
    carbsPer100g: 6.0,
    fatPer100g: 0.4
  },
  {
    id: 'veg-shiitake-mushroom',
    name: '香菇',
    aliases: ['鲜香菇', '花菇', '冬菇'],
    category: '蔬菜菌菇',
    defaultServingGrams: 100,
    defaultServingLabel: '约5朵',
    caloriesPer100g: 26,
    proteinPer100g: 2.2,
    carbsPer100g: 5.2,
    fatPer100g: 0.3
  },
  {
    id: 'veg-napa-cabbage',
    name: '大白菜',
    aliases: ['白菜', '娃娃菜', '黄芽白'],
    category: '蔬菜菌菇',
    defaultServingGrams: 150,
    defaultServingLabel: '约3片叶',
    caloriesPer100g: 18,
    proteinPer100g: 1.5,
    carbsPer100g: 3.2,
    fatPer100g: 0.1
  },
  {
    id: 'veg-celery',
    name: '西芹',
    aliases: ['芹菜', '香芹', '水芹'],
    category: '蔬菜菌菇',
    defaultServingGrams: 120,
    defaultServingLabel: '2根',
    caloriesPer100g: 16,
    proteinPer100g: 0.8,
    carbsPer100g: 3.5,
    fatPer100g: 0.2
  },
  {
    id: 'veg-winter-melon',
    name: '冬瓜',
    aliases: ['清煮冬瓜', '冬瓜片'],
    category: '蔬菜菌菇',
    defaultServingGrams: 150,
    defaultServingLabel: '1碗',
    caloriesPer100g: 12,
    proteinPer100g: 0.4,
    carbsPer100g: 2.6,
    fatPer100g: 0.1
  },
  {
    id: 'veg-celtuce-leaf',
    name: '油麦菜',
    aliases: ['凤尾菜', '白灼油麦菜'],
    category: '蔬菜菌菇',
    defaultServingGrams: 150,
    defaultServingLabel: '1盘(生重)',
    caloriesPer100g: 21,
    proteinPer100g: 1.4,
    carbsPer100g: 3.6,
    fatPer100g: 0.3
  },
  {
    id: 'veg-asparagus',
    name: '芦笋',
    aliases: ['绿芦笋', '白灼芦笋'],
    category: '蔬菜菌菇',
    defaultServingGrams: 100,
    defaultServingLabel: '约6根',
    caloriesPer100g: 22,
    proteinPer100g: 2.2,
    carbsPer100g: 3.9,
    fatPer100g: 0.1
  },
  {
    id: 'veg-purple-cabbage',
    name: '紫甘蓝',
    aliases: ['紫包菜', '紫圆白菜'],
    category: '蔬菜菌菇',
    defaultServingGrams: 100,
    defaultServingLabel: '1小碗',
    caloriesPer100g: 31,
    proteinPer100g: 1.4,
    carbsPer100g: 7.4,
    fatPer100g: 0.2
  },
  {
    id: 'veg-steamed-pumpkin',
    name: '南瓜(蒸)',
    aliases: ['贝贝南瓜', '蒸南瓜', '老南瓜'],
    category: '蔬菜菌菇',
    defaultServingGrams: 150,
    defaultServingLabel: '2块',
    caloriesPer100g: 45,
    proteinPer100g: 1.1,
    carbsPer100g: 10.2,
    fatPer100g: 0.1
  },

  // ===================== 水果坚果 (16) =====================
  {
    id: 'fruit-apple',
    name: '苹果',
    aliases: ['红富士', '青苹果', '阿克苏苹果'],
    category: '水果坚果',
    defaultServingGrams: 180,
    defaultServingLabel: '1个(去核)',
    caloriesPer100g: 53,
    proteinPer100g: 0.4,
    carbsPer100g: 13.7,
    fatPer100g: 0.2
  },
  {
    id: 'fruit-banana',
    name: '香蕉',
    aliases: ['小米蕉', '皇帝蕉'],
    category: '水果坚果',
    defaultServingGrams: 100,
    defaultServingLabel: '1根(去皮)',
    caloriesPer100g: 93,
    proteinPer100g: 1.4,
    carbsPer100g: 22.0,
    fatPer100g: 0.2
  },
  {
    id: 'fruit-blueberry',
    name: '蓝莓',
    aliases: ['鲜蓝莓', '花香蓝莓'],
    category: '水果坚果',
    defaultServingGrams: 80,
    defaultServingLabel: '1小盒',
    caloriesPer100g: 57,
    proteinPer100g: 0.7,
    carbsPer100g: 14.5,
    fatPer100g: 0.3
  },
  {
    id: 'fruit-strawberry',
    name: '草莓',
    aliases: ['丹东草莓', '奶油草莓'],
    category: '水果坚果',
    defaultServingGrams: 120,
    defaultServingLabel: '约6颗',
    caloriesPer100g: 32,
    proteinPer100g: 1.0,
    carbsPer100g: 7.1,
    fatPer100g: 0.2
  },
  {
    id: 'fruit-orange',
    name: '橙子',
    aliases: ['脐橙', '赣南脐橙', '爱媛果冻橙'],
    category: '水果坚果',
    defaultServingGrams: 180,
    defaultServingLabel: '1个(去皮)',
    caloriesPer100g: 48,
    proteinPer100g: 0.8,
    carbsPer100g: 11.1,
    fatPer100g: 0.2
  },
  {
    id: 'fruit-watermelon',
    name: '西瓜',
    aliases: ['麒麟瓜', '8424西瓜'],
    category: '水果坚果',
    defaultServingGrams: 250,
    defaultServingLabel: '1大块(去皮)',
    caloriesPer100g: 31,
    proteinPer100g: 0.6,
    carbsPer100g: 6.8,
    fatPer100g: 0.1
  },
  {
    id: 'fruit-avocado',
    name: '牛油果',
    aliases: ['鳄梨'],
    category: '水果坚果',
    defaultServingGrams: 70,
    defaultServingLabel: '半个(去核皮)',
    caloriesPer100g: 160,
    proteinPer100g: 2.0,
    carbsPer100g: 8.5,
    fatPer100g: 14.7
  },
  {
    id: 'fruit-kiwi',
    name: '猕猴桃',
    aliases: ['奇异果', '金奇异果', '绿心猕猴桃'],
    category: '水果坚果',
    defaultServingGrams: 100,
    defaultServingLabel: '1个(去皮)',
    caloriesPer100g: 61,
    proteinPer100g: 0.8,
    carbsPer100g: 14.5,
    fatPer100g: 0.6
  },
  {
    id: 'fruit-kyoho-grape',
    name: '巨峰葡萄',
    aliases: ['葡萄', '阳光玫瑰', '红提'],
    category: '水果坚果',
    defaultServingGrams: 120,
    defaultServingLabel: '约15颗',
    caloriesPer100g: 45,
    proteinPer100g: 0.5,
    carbsPer100g: 10.3,
    fatPer100g: 0.2
  },
  {
    id: 'fruit-dragon-fruit',
    name: '火龙果',
    aliases: ['红心火龙果', '白心火龙果'],
    category: '水果坚果',
    defaultServingGrams: 200,
    defaultServingLabel: '半个(去皮)',
    caloriesPer100g: 55,
    proteinPer100g: 1.1,
    carbsPer100g: 13.3,
    fatPer100g: 0.2
  },
  {
    id: 'fruit-pear',
    name: '梨',
    aliases: ['雪梨', '库尔勒香梨', '皇冠梨'],
    category: '水果坚果',
    defaultServingGrams: 180,
    defaultServingLabel: '1个(去核)',
    caloriesPer100g: 50,
    proteinPer100g: 0.4,
    carbsPer100g: 13.1,
    fatPer100g: 0.2
  },
  {
    id: 'fruit-pomelo',
    name: '柚子',
    aliases: ['红心柚', '蜜柚', '沙田柚', '西柚'],
    category: '水果坚果',
    defaultServingGrams: 150,
    defaultServingLabel: '2瓣',
    caloriesPer100g: 42,
    proteinPer100g: 0.8,
    carbsPer100g: 9.5,
    fatPer100g: 0.2
  },
  {
    id: 'nut-almonds',
    name: '原味巴旦木',
    aliases: ['大杏仁', '扁桃仁', '巴旦木'],
    category: '水果坚果',
    defaultServingGrams: 15,
    defaultServingLabel: '约12颗',
    caloriesPer100g: 579,
    proteinPer100g: 21.2,
    carbsPer100g: 21.6,
    fatPer100g: 49.9
  },
  {
    id: 'nut-walnuts',
    name: '核桃仁',
    aliases: ['核桃', '原味核桃', '纸皮核桃'],
    category: '水果坚果',
    defaultServingGrams: 15,
    defaultServingLabel: '约2个核桃',
    caloriesPer100g: 654,
    proteinPer100g: 15.2,
    carbsPer100g: 13.7,
    fatPer100g: 65.2
  },
  {
    id: 'nut-peanuts',
    name: '原味花生',
    aliases: ['花生米', '烤花生', '炒花生'],
    category: '水果坚果',
    defaultServingGrams: 20,
    defaultServingLabel: '1小把',
    caloriesPer100g: 567,
    proteinPer100g: 25.8,
    carbsPer100g: 16.1,
    fatPer100g: 49.2
  },
  {
    id: 'nut-cashews',
    name: '腰果',
    aliases: ['原味腰果', '烤腰果'],
    category: '水果坚果',
    defaultServingGrams: 15,
    defaultServingLabel: '约10颗',
    caloriesPer100g: 553,
    proteinPer100g: 18.2,
    carbsPer100g: 30.2,
    fatPer100g: 43.8
  },

  // ===================== 快餐小吃饮品 (16) =====================
  {
    id: 'drink-iced-americano',
    name: '冰美式咖啡',
    aliases: ['美式咖啡', '黑咖啡', '瑞幸美式', '星巴克美式'],
    category: '快餐小吃饮品',
    defaultServingGrams: 350,
    defaultServingLabel: '1大杯(350ml)',
    caloriesPer100g: 3,
    proteinPer100g: 0.2,
    carbsPer100g: 0.5,
    fatPer100g: 0.0
  },
  {
    id: 'drink-unsweetened-latte',
    name: '原味拿铁(无糖)',
    aliases: ['拿铁', '冰拿铁', '瑞幸拿铁', '无糖拿铁'],
    category: '快餐小吃饮品',
    defaultServingGrams: 350,
    defaultServingLabel: '1大杯(350ml)',
    caloriesPer100g: 42,
    proteinPer100g: 2.2,
    carbsPer100g: 3.5,
    fatPer100g: 2.2
  },
  {
    id: 'drink-bubble-tea-half-sugar',
    name: '珍珠奶茶(半糖)',
    aliases: ['奶茶', '波霸奶茶', '黑糖珍珠奶茶'],
    category: '快餐小吃饮品',
    defaultServingGrams: 500,
    defaultServingLabel: '1中杯(500ml)',
    caloriesPer100g: 82,
    proteinPer100g: 1.2,
    carbsPer100g: 13.5,
    fatPer100g: 2.6
  },
  {
    id: 'drink-chagee-boyajuexian',
    name: '霸王茶姬伯牙绝弦(少糖)',
    aliases: ['伯牙绝弦', '霸王茶姬', '轻乳茶', '茉莉鲜奶茶'],
    category: '快餐小吃饮品',
    defaultServingGrams: 480,
    defaultServingLabel: '1中杯(480ml)',
    caloriesPer100g: 44,
    proteinPer100g: 1.3,
    carbsPer100g: 6.2,
    fatPer100g: 1.6
  },
  {
    id: 'drink-coca-cola',
    name: '可口可乐',
    aliases: ['可乐', '百事可乐', '快乐水'],
    category: '快餐小吃饮品',
    defaultServingGrams: 330,
    defaultServingLabel: '1罐(330ml)',
    caloriesPer100g: 43,
    proteinPer100g: 0.0,
    carbsPer100g: 10.6,
    fatPer100g: 0.0
  },
  {
    id: 'drink-zero-cola',
    name: '无糖可乐',
    aliases: ['零度可乐', '无糖百事', '0卡可乐'],
    category: '快餐小吃饮品',
    defaultServingGrams: 330,
    defaultServingLabel: '1罐(330ml)',
    caloriesPer100g: 0,
    proteinPer100g: 0.0,
    carbsPer100g: 0.0,
    fatPer100g: 0.0
  },
  {
    id: 'fastfood-mcd-grilled-chicken-burger',
    name: '麦当劳板烧鸡腿堡',
    aliases: ['板烧鸡腿堡', '麦当劳汉堡'],
    category: '快餐小吃饮品',
    defaultServingGrams: 195,
    defaultServingLabel: '1个',
    caloriesPer100g: 216,
    proteinPer100g: 13.8,
    carbsPer100g: 21.5,
    fatPer100g: 8.2
  },
  {
    id: 'fastfood-mcd-big-mac',
    name: '麦当劳巨无霸',
    aliases: ['巨无霸', '双层牛肉汉堡'],
    category: '快餐小吃饮品',
    defaultServingGrams: 215,
    defaultServingLabel: '1个',
    caloriesPer100g: 242,
    proteinPer100g: 12.0,
    carbsPer100g: 20.6,
    fatPer100g: 12.4
  },
  {
    id: 'fastfood-kfc-zinger-burger',
    name: '肯德基香辣鸡腿堡',
    aliases: ['香辣鸡腿堡', 'KFC汉堡', '炸鸡汉堡'],
    category: '快餐小吃饮品',
    defaultServingGrams: 210,
    defaultServingLabel: '1个',
    caloriesPer100g: 268,
    proteinPer100g: 12.6,
    carbsPer100g: 22.8,
    fatPer100g: 14.0
  },
  {
    id: 'fastfood-french-fries',
    name: '炸薯条',
    aliases: ['薯条', '麦当劳薯条', '肯德基薯条'],
    category: '快餐小吃饮品',
    defaultServingGrams: 110,
    defaultServingLabel: '1中份',
    caloriesPer100g: 312,
    proteinPer100g: 3.4,
    carbsPer100g: 41.4,
    fatPer100g: 14.7
  },
  {
    id: 'fastfood-italian-pizza',
    name: '意式披萨',
    aliases: ['披萨', '必胜客披萨', '芝士披萨'],
    category: '快餐小吃饮品',
    defaultServingGrams: 120,
    defaultServingLabel: '1片',
    caloriesPer100g: 266,
    proteinPer100g: 11.4,
    carbsPer100g: 33.3,
    fatPer100g: 9.8
  },
  {
    id: 'fastfood-malatang',
    name: '麻辣烫(清汤不喝汤)',
    aliases: ['麻辣烫', '骨汤麻辣烫', '杨国福', '张亮麻辣烫'],
    category: '快餐小吃饮品',
    defaultServingGrams: 450,
    defaultServingLabel: '1碗(固形物)',
    caloriesPer100g: 108,
    proteinPer100g: 6.5,
    carbsPer100g: 10.2,
    fatPer100g: 4.6
  },
  {
    id: 'fastfood-shaxian-chicken-rice',
    name: '沙县鸡腿饭',
    aliases: ['沙县小吃', '卤鸡腿饭'],
    category: '快餐小吃饮品',
    defaultServingGrams: 480,
    defaultServingLabel: '1份',
    caloriesPer100g: 158,
    proteinPer100g: 9.2,
    carbsPer100g: 20.8,
    fatPer100g: 4.2
  },
  {
    id: 'fastfood-longjiang-pork-trotter-rice',
    name: '隆江猪脚饭',
    aliases: ['猪脚饭', '卤猪脚饭'],
    category: '快餐小吃饮品',
    defaultServingGrams: 460,
    defaultServingLabel: '1份',
    caloriesPer100g: 198,
    proteinPer100g: 8.8,
    carbsPer100g: 21.5,
    fatPer100g: 8.6
  },
  {
    id: 'fastfood-lanzhou-beef-noodles',
    name: '兰州牛肉拉面',
    aliases: ['兰州拉面', '牛肉拉面', '牛肉面'],
    category: '快餐小吃饮品',
    defaultServingGrams: 450,
    defaultServingLabel: '1碗(少汤)',
    caloriesPer100g: 114,
    proteinPer100g: 4.8,
    carbsPer100g: 18.6,
    fatPer100g: 2.2
  },
  {
    id: 'fastfood-suanlafen',
    name: '酸辣粉',
    aliases: ['重庆酸辣粉', '红薯酸辣粉'],
    category: '快餐小吃饮品',
    defaultServingGrams: 380,
    defaultServingLabel: '1碗(固形物)',
    caloriesPer100g: 126,
    proteinPer100g: 2.2,
    carbsPer100g: 21.8,
    fatPer100g: 3.4
  }
];

export function searchPresetFoods(query: string, category?: FoodCategory): PresetFoodItem[] {
  const pool = category
    ? PRESET_FOODS.filter((item) => item.category === category)
    : PRESET_FOODS;

  const normalized = query.trim().toLowerCase();
  if (!normalized) {
    return pool;
  }

  const nameExactOrPrefix: PresetFoodItem[] = [];
  const nameContains: PresetFoodItem[] = [];
  const aliasMatches: PresetFoodItem[] = [];

  for (const item of pool) {
    const lowerName = item.name.toLowerCase();
    if (lowerName === normalized || lowerName.startsWith(normalized)) {
      nameExactOrPrefix.push(item);
    } else if (lowerName.includes(normalized)) {
      nameContains.push(item);
    } else if (
      item.aliases?.some((alias) => alias.toLowerCase().includes(normalized)) ||
      item.category.toLowerCase().includes(normalized)
    ) {
      aliasMatches.push(item);
    }
  }

  return [...nameExactOrPrefix, ...nameContains, ...aliasMatches];
}

function roundToInteger(value: number): number {
  return Math.round(Number(value.toPrecision(12)));
}

function roundToOneDecimal(value: number): number {
  return Math.round(Number((value * 10).toPrecision(12))) / 10;
}

export function scalePresetFoodByGrams(item: PresetFoodItem, grams: number): ScaledFoodMacros {
  const safeGrams = Number.isFinite(grams) && grams > 0 ? grams : 0;
  const ratio = safeGrams / 100;

  return {
    calories: roundToInteger(item.caloriesPer100g * ratio),
    proteinG: roundToOneDecimal(item.proteinPer100g * ratio),
    carbsG: roundToOneDecimal(item.carbsPer100g * ratio),
    fatG: roundToOneDecimal(item.fatPer100g * ratio)
  };
}
