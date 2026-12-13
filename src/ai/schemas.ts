import { z } from 'zod';
import type { RecommendedGoals } from '../types/models';

const num = z.coerce.number().finite().nonnegative();

export const AiMealSubItemSchema = z.object({
  name: z.string().min(1),
  amountDesc: z.string().default('1份'),
  calories: num,
  proteinG: num,
  carbsG: num,
  fatG: num,
  fiberG: num.default(0),
  sodiumMg: num.default(0),
  potassiumMg: num.default(0)
});

export const AiMealResultSchema = z.object({
  title: z.string().min(1),
  portionNote: z.string().default('1份'),
  calories: num,
  proteinG: num,
  carbsG: num,
  fatG: num,
  fiberG: num.default(0),
  sodiumMg: num.default(0),
  potassiumMg: num.default(0),
  items: z.array(AiMealSubItemSchema).default([])
});

export type AiMealResult = z.infer<typeof AiMealResultSchema>;

export const WorkoutTimingTagSchema = z
  .enum(['regular', 'pre_workout', 'post_workout', 'before_bed'])
  .catch('regular');

export const AiCustomRecipeResultSchema = z.object({
  title: z.string().min(1),
  antiDryTip: z.string().default('注意控火锁水，逆纹切配口感更嫩滑'),
  steps: z.array(z.string().min(1)).default([]),
  timingTag: WorkoutTimingTagSchema.default('regular'),
  portionNote: z.string().default('1份备赛餐'),
  calories: num,
  proteinG: num,
  carbsG: num,
  fatG: num,
  fiberG: num.default(0),
  sodiumMg: num.default(0),
  potassiumMg: num.default(0),
  items: z.array(AiMealSubItemSchema).default([])
});

export type AiCustomRecipeResult = z.infer<typeof AiCustomRecipeResultSchema>;

export const AiStrengthResultSchema = z.object({
  title: z.string().min(1),
  durationMinutes: z.coerce.number().int().positive().default(45),
  metValue: z.coerce.number().min(2.5).max(12).default(4.8),
  exercises: z.array(
    z.object({
      name: z.string().min(1),
      muscleGroup: z.string().optional(),
      sets: z.array(
        z.object({
          weightKg: num,
          reps: z.coerce.number().int().positive()
        })
      )
    })
  )
});

export type AiStrengthResult = z.infer<typeof AiStrengthResultSchema>;

const SuggestedGoalsSchema = z.object({
  bmr: num,
  baseTdee: num,
  targetCalories: num,
  targetProteinG: num,
  targetCarbsG: num,
  targetFatG: num
});

export function extractJsonObject(rawText: string): unknown {
  const fenced = rawText.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : rawText.trim();
  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
    throw new Error('AI 未返回有效的 JSON 数据结构，请重试或补充更清晰的描述');
  }
  try {
    return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
  } catch {
    throw new Error('AI 返回的 JSON 格式无法解析，请重试或补充更清晰的描述');
  }
}

export function parseAiMealResult(rawText: string): AiMealResult {
  const obj = extractJsonObject(rawText);
  return AiMealResultSchema.parse(obj);
}

export function parseAiCustomRecipeResult(rawText: string): AiCustomRecipeResult {
  const obj = extractJsonObject(rawText);
  return AiCustomRecipeResultSchema.parse(obj);
}

export function parseAiStrengthResult(rawText: string): AiStrengthResult {
  const obj = extractJsonObject(rawText);
  return AiStrengthResultSchema.parse(obj);
}

export function parseCoachReplyWithOptionalGoals(rawText: string): {
  cleanText: string;
  suggestedGoals?: RecommendedGoals;
} {
  const goalBlockRegex = /```\s*califit-goals\s*([\s\S]*?)```/i;
  const match = rawText.match(goalBlockRegex);
  if (!match) {
    return { cleanText: rawText.trim() };
  }
  try {
    const parsed = SuggestedGoalsSchema.parse(JSON.parse(match[1].trim()));
    return {
      cleanText: rawText.replace(goalBlockRegex, '').trim(),
      suggestedGoals: parsed
    };
  } catch {
    return { cleanText: rawText.replace(goalBlockRegex, '').trim() };
  }
}
