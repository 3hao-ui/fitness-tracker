import { describe, expect, it } from 'vitest';
import {
  extractJsonObject,
  parseAiCustomRecipeResult,
  parseAiMealResult,
  parseAiMenuSniperResult,
  parseAiNutritionLabelResult,
  parseAiPhysiqueAssessmentResult,
  parseAiQuickLogBundle,
  parseAiStrengthResult,
  parseAiWorkoutSplitPlanResult,
  parseCoachReplyWithActions,
  parseCoachReplyWithOptionalGoals,
  stripCoachActionBlocksForStreamPreview
} from './schemas';

describe('AI JSON extraction and Zod validation', () => {
  it('extracts JSON cleanly even when wrapped in markdown fences and extra commentary', () => {
    const raw =
      '好的，为你拆解这道家常菜：\n```json\n{"title":"少油番茄炒蛋","portionNote":"1盘约280g","calories":"310","proteinG":16.5,"carbsG":14,"fatG":21,"items":[{"name":"鸡蛋2个","amountDesc":"110g","calories":158,"proteinG":13.6,"carbsG":1.2,"fatG":10.6}]}\n```\n祝用餐愉快！';
    const meal = parseAiMealResult(raw);
    expect(meal.title).toBe('少油番茄炒蛋');
    expect(meal.portionNote).toBe('1盘约280g');
    expect(meal.calories).toBe(310); // coerced from string "310"
    expect(meal.proteinG).toBe(16.5);
    expect(meal.carbsG).toBe(14);
    expect(meal.fatG).toBe(21);
    expect(meal.sodiumMg).toBe(0);
    expect(meal.potassiumMg).toBe(0);
    expect(meal.items).toHaveLength(1);
    expect(meal.items[0]).toEqual({
      name: '鸡蛋2个',
      amountDesc: '110g',
      calories: 158,
      proteinG: 13.6,
      carbsG: 1.2,
      fatG: 10.6,
      fiberG: 0,
      sodiumMg: 0,
      potassiumMg: 0
    });
  });

  it('parses explicit sodiumMg at meal and item levels for raw-weight and condiment inputs', () => {
    const raw = JSON.stringify({
      title: '备赛生鸡胸套餐',
      portionNote: '200g生鸡胸+1g盐+5g橄榄油',
      calories: 281,
      proteinG: 46.2,
      carbsG: 0,
      fatG: 8.8,
      sodiumMg: '523',
      potassiumMg: '660',
      items: [
        {
          name: '鸡胸肉(生重)',
          amountDesc: '200g',
          calories: 236,
          proteinG: 46.2,
          carbsG: 0,
          fatG: 3.8,
          sodiumMg: 130,
          potassiumMg: 660
        },
        {
          name: '食盐',
          amountDesc: '1g',
          calories: 0,
          proteinG: 0,
          carbsG: 0,
          fatG: 0,
          sodiumMg: 393,
          potassiumMg: 0
        },
        {
          name: '特级初榨橄榄油',
          amountDesc: '5g',
          calories: 45,
          proteinG: 0,
          carbsG: 0,
          fatG: 5,
          sodiumMg: 0,
          potassiumMg: 0
        }
      ]
    });

    const meal = parseAiMealResult(raw);
    expect(meal.sodiumMg).toBe(523);
    expect(meal.potassiumMg).toBe(660);
    expect(meal.items).toHaveLength(3);
    expect(meal.items[0].sodiumMg).toBe(130);
    expect(meal.items[0].potassiumMg).toBe(660);
    expect(meal.items[1].sodiumMg).toBe(393);
    expect(meal.items[1].potassiumMg).toBe(0);
    expect(meal.items[2].sodiumMg).toBe(0);
    expect(meal.items[2].potassiumMg).toBe(0);
  });

  it('parses natural language strength training output into structured sets', () => {
    const raw = JSON.stringify({
      title: '胸+三头训练',
      durationMinutes: 50,
      metValue: 4.8,
      exercises: [
        {
          name: '平板杠铃卧推',
          muscleGroup: '胸部',
          sets: [
            { weightKg: 60, reps: 10 },
            { weightKg: 60, reps: 10 }
          ]
        }
      ]
    });
    const parsed = parseAiStrengthResult(raw);
    expect(parsed.title).toBe('胸+三头训练');
    expect(parsed.durationMinutes).toBe(50);
    expect(parsed.metValue).toBe(4.8);
    expect(parsed.exercises).toHaveLength(1);
    expect(parsed.exercises[0].name).toBe('平板杠铃卧推');
    expect(parsed.exercises[0].muscleGroup).toBe('胸部');
    expect(parsed.exercises[0].sets).toEqual([
      { weightKg: 60, reps: 10 },
      { weightKg: 60, reps: 10 }
    ]);
  });

  it('extracts optional suggestedGoals block from AI coach conversational text', () => {
    const reply =
      '根据你 75kg 减脂需求，建议每天摄入 1890 大卡。\n``` califit-goals\n{"bmr":1738,"baseTdee":2346,"targetCalories":1890,"targetProteinG":135,"targetCarbsG":202,"targetFatG":60}\n```';
    const res = parseCoachReplyWithOptionalGoals(reply);
    expect(res.cleanText).toBe('根据你 75kg 减脂需求，建议每天摄入 1890 大卡。');
    expect(res.cleanText).not.toContain('califit-goals');
    expect(res.suggestedGoals).toEqual({
      bmr: 1738,
      baseTdee: 2346,
      targetCalories: 1890,
      targetProteinG: 135,
      targetCarbsG: 202,
      targetFatG: 60
    });
    expect(extractJsonObject('{"ok":1}')).toEqual({ ok: 1 });
  });

  it('handles coach replies without a goals block cleanly', () => {
    const reply = '  今天蛋白质还差 35g，晚餐可以加一块 150g 鸡胸肉或两颗水煮蛋。  ';
    const res = parseCoachReplyWithOptionalGoals(reply);
    expect(res.cleanText).toBe('今天蛋白质还差 35g，晚餐可以加一块 150g 鸡胸肉或两颗水煮蛋。');
    expect(res.suggestedGoals).toBeUndefined();
  });

  it('handles malformed goals block gracefully without crashing', () => {
    const reply =
      '建议调整热量缺口。\n```califit-goals\n{ invalid json }\n```\n保持充足睡眠。';
    const res = parseCoachReplyWithOptionalGoals(reply);
    expect(res.suggestedGoals).toBeUndefined();
    expect(res.cleanText).toContain('建议调整热量缺口。');
    expect(res.cleanText).toContain('保持充足睡眠。');
    expect(res.cleanText).not.toContain('califit-goals');
  });

  it('throws a readable Chinese error when text contains no JSON object', () => {
    expect(() => extractJsonObject('抱歉，我无法识别这张图片')).toThrow(
      /未返回有效的 JSON/
    );
  });

  it('parses AI custom fridge prep recipe with steps, antiDryTip, timingTag, sodiumMg, and items', () => {
    const raw = `\`\`\`json
{
  "title": "柠檬黑椒罗非鱼米饭碗",
  "antiDryTip": "罗非鱼柳抹柠檬汁空气炸锅185度烤8分钟锁水不腥",
  "steps": ["大米蒸熟", "罗非鱼柳调味烤8分钟", "芦笋焯水装盒"],
  "timingTag": "post_workout",
  "portionNote": "200g生罗非鱼+70g生大米+120g芦笋",
  "calories": "468",
  "proteinG": 48.3,
  "carbsG": 58.7,
  "fatG": 3.9,
  "sodiumMg": 310,
  "potassiumMg": 846,
  "items": [
    {
      "name": "罗非鱼柳(生重)",
      "amountDesc": "200g(生重)",
      "calories": 192,
      "proteinG": 40.2,
      "carbsG": 0,
      "fatG": 3.4,
      "sodiumMg": 104,
      "potassiumMg": 604
    }
  ]
}
\`\`\``;
    const recipe = parseAiCustomRecipeResult(raw);
    expect(recipe.title).toBe('柠檬黑椒罗非鱼米饭碗');
    expect(recipe.antiDryTip).toContain('185度');
    expect(recipe.steps).toHaveLength(3);
    expect(recipe.timingTag).toBe('post_workout');
    expect(recipe.calories).toBe(468);
    expect(recipe.sodiumMg).toBe(310);
    expect(recipe.potassiumMg).toBe(846);
    expect(recipe.items).toHaveLength(1);
    expect(recipe.items[0].potassiumMg).toBe(604);

    // Invalid timingTag gracefully falls back to 'regular'
    const fallback = parseAiCustomRecipeResult(
      JSON.stringify({
        title: '快手鸡胸沙拉',
        calories: 320,
        proteinG: 42,
        carbsG: 12,
        fatG: 8,
        timingTag: 'unknown_slot'
      })
    );
    expect(fallback.timingTag).toBe('regular');
    expect(fallback.steps).toEqual([]);
    expect(fallback.sodiumMg).toBe(0);
    expect(fallback.potassiumMg).toBe(0);
  });

  it('parses GB 28050 nutrition labels and auto-converts kJ to kcal when LLM echoes kJ verbatim', () => {
    const raw = JSON.stringify({
      productName: '某品牌全麦苏打饼干',
      basisType: 'per_100g',
      basisLabel: '每100g',
      servingGrams: 50,
      energyKjPerBasis: 1850,
      caloriesPerBasis: 1850, // LLM accidentally echoed kJ into kcal!
      proteinGPerBasis: 8.5,
      carbsGPerBasis: 58.2,
      fatGPerBasis: 18.4,
      fiberGPerBasis: 3.1,
      sodiumMgPerBasis: 680,
      cleanLevel: 'assassin',
      assassinWarnings: ['配料表含起酥油（隐形反式脂肪/高饱和脂）', '小麦粉排第一，伪全麦高热量'],
      summaryTip: '每100g高达442kcal，减脂期建议控制在30g以内'
    });

    const parsed = parseAiNutritionLabelResult(raw);
    expect(parsed.productName).toBe('某品牌全麦苏打饼干');
    expect(parsed.caloriesPerBasis).toBe(Math.round(1850 / 4.184));
    expect(parsed.cleanLevel).toBe('assassin');
    expect(parsed.assassinWarnings).toHaveLength(2);
    expect(parsed.sodiumMgPerBasis).toBe(680);
  });

  it('parses restaurant/takeout menu sniper combos and landmines', () => {
    const raw = JSON.stringify({
      sceneSummary: '广式烧腊外卖高蛋白优选',
      recommendations: [
        {
          title: '去皮白切鸡双拼瘦叉烧 + 半碗米饭 + 烫菜心',
          portionNote: '去皮白切鸡150g+半碗米饭100g+菜心150g',
          whyItFits: '补齐今日剩余42g蛋白质缺口且控脂控钠',
          merchantNote: '白切鸡去皮、免淋明油、姜蓉酱油分装、米饭减半',
          calories: 495,
          proteinG: 44,
          carbsG: 52,
          fatG: 11,
          fiberG: 3.5,
          sodiumMg: 620,
          potassiumMg: 780,
          items: [
            {
              name: '去皮白切鸡',
              amountDesc: '150g',
              calories: 248,
              proteinG: 38,
              carbsG: 0,
              fatG: 9.5,
              sodiumMg: 260,
              potassiumMg: 420
            }
          ]
        }
      ],
      landmines: ['隆江猪脚饭（肥皮脂肪极高且卤汁钠超标）', '烧鸭饭（鸭皮油脂含量极高）']
    });

    const parsed = parseAiMenuSniperResult(raw);
    expect(parsed.recommendations).toHaveLength(1);
    expect(parsed.recommendations[0].merchantNote).toContain('免淋明油');
    expect(parsed.landmines).toHaveLength(2);
  });

  it('extracts multiple coach action blocks (phase, goals, meal, template, carb-day) and strips streaming preview cleanly', () => {
    const reply = `根据你当前 75kg、体脂约 18%，想要腹肌清晰（~12%），建议开启 12 周腹肌刷脂期。
\`\`\`califit-phase
{"type":"cut","title":"12周腹肌刷脂期","durationWeeks":12,"startWeightKg":75,"targetWeightKg":70,"targetBodyFatPercent":12}
\`\`\`
\`\`\`califit-goals
{"bmr":1730,"baseTdee":2400,"targetCalories":1920,"targetProteinG":145,"targetCarbsG":200,"targetFatG":58}
\`\`\`
\`\`\`califit-meal
{"title":"晚间补蛋白鸡胸碗","portionNote":"180g生鸡胸+100g米饭","mealType":"dinner","timingTag":"post_workout","calories":380,"proteinG":44,"carbsG":38,"fatG":5,"sodiumMg":320}
\`\`\`
\`\`\`califit-template
{"name":"腹肌与推类强化课表","splitTag":"胸肩腹","defaultDurationMinutes":55,"exercises":[{"name":"悬垂举腿","muscleGroup":"核心","defaultSets":4,"defaultWeightKg":0,"defaultReps":15,"restSeconds":60}]}
\`\`\`
\`\`\`califit-carb-day
{"carbDayType":"high"}
\`\`\``;

    const parsed = parseCoachReplyWithActions(reply, '2026-12-13');
    expect(parsed.cleanText).toBe('根据你当前 75kg、体脂约 18%，想要腹肌清晰（~12%），建议开启 12 周腹肌刷脂期。');
    expect(parsed.suggestedPhase?.startDate).toBe('2026-12-13');
    expect(parsed.suggestedPhase?.targetBodyFatPercent).toBe(12);
    expect(parsed.suggestedGoals?.targetCalories).toBe(1920);
    expect(parsed.suggestedMeal?.mealType).toBe('dinner');
    expect(parsed.suggestedTemplate?.exercises[0].name).toBe('悬垂举腿');
    expect(parsed.suggestedCarbDay).toBe('high');

    // In-progress streaming text hides trailing open califit- block
    const streamingPartial =
      '建议开启 12 周腹肌刷脂期。\n```califit-phase\n{"type":"cut","title":"12周腹肌';
    expect(stripCoachActionBlocksForStreamPreview(streamingPartial)).toBe(
      '建议开启 12 周腹肌刷脂期。'
    );
  });

  it('parses AI periodized workout split plan, physique assessment, and universal quick log bundle', () => {
    const split = parseAiWorkoutSplitPlanResult(
      JSON.stringify({
        programTitle: '4天上下肢腹肌与倒三角强化课表',
        periodizationNote: '减脂期保强度控容量，核心每周12组渐进负重',
        days: [
          {
            name: 'Day 1 上肢推+核心',
            splitTag: 'AI四分化',
            defaultDurationMinutes: 60,
            focusNote: '上胸与中束优先',
            exercises: [
              {
                name: '上斜哑铃卧推',
                muscleGroup: '胸部',
                defaultSets: 4,
                defaultWeightKg: 24,
                defaultReps: 10,
                restSeconds: 120
              }
            ]
          }
        ]
      })
    );
    expect(split.days).toHaveLength(1);
    expect(split.days[0].exercises[0].defaultWeightKg).toBe(24);

    const physique = parseAiPhysiqueAssessmentResult(
      JSON.stringify({
        estimatedBodyFatRange: '13%~15%（结合海军体脂14.2%交叉校准）',
        abDefinitionStatus: '上腹轮廓明显，下腹尚有薄层皮脂',
        recompComparisonNote: '对比四周前腰围明显收窄且三角肌中束更饱满',
        strengths: ['肩腰比框架优秀'],
        weakPoints: ['上胸锁骨部饱满度偏弱'],
        nextActionPlan: ['每周增加4组上斜推举与4组悬垂举腿']
      })
    );
    expect(physique.estimatedBodyFatRange).toContain('13%~15%');
    expect(physique.nextActionPlan).toHaveLength(1);

    const bundle = parseAiQuickLogBundle(
      JSON.stringify({
        summaryNote: '识别到1餐、1次力量训练、500ml饮水与体重记录',
        meals: [
          {
            mealType: 'lunch',
            title: '鸡胸米饭碗',
            portionNote: '180g生鸡胸+1碗米饭',
            calories: 430,
            proteinG: 45,
            carbsG: 46,
            fatG: 5.5,
            sodiumMg: 420
          }
        ],
        workouts: [
          {
            category: 'strength',
            title: '推胸训练',
            durationMinutes: 45,
            metValue: 5,
            exercises: [
              {
                name: '平板杠铃卧推',
                muscleGroup: '胸部',
                sets: [
                  { weightKg: 80, reps: 8 },
                  { weightKg: 80, reps: 8 }
                ]
              }
            ]
          }
        ],
        waterDeltaMl: 500,
        weightKg: 73.6
      })
    );
    expect(bundle.meals).toHaveLength(1);
    expect(bundle.workouts[0].exercises[0].sets).toHaveLength(2);
    expect(bundle.waterDeltaMl).toBe(500);
    expect(bundle.weightKg).toBe(73.6);

    // Empty bundle throws readable Chinese error
    expect(() =>
      parseAiQuickLogBundle(
        JSON.stringify({ meals: [], workouts: [], waterDeltaMl: 0 })
      )
    ).toThrow(/未能从这句话中识别出/);
  });
});
