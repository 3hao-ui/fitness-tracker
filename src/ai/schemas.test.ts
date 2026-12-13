import { describe, expect, it } from 'vitest';
import {
  extractJsonObject,
  parseAiCustomRecipeResult,
  parseAiMealResult,
  parseAiStrengthResult,
  parseCoachReplyWithOptionalGoals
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
});
