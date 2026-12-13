import { z } from 'zod';
import type {
  CarbDayType,
  CoachSuggestedMeal,
  CoachSuggestedTemplate,
  FitnessPhasePlan,
  RecommendedGoals
} from '../types/models';
import { getTodayDateStr } from '../utils/date';

const num = z.coerce.number().finite().nonnegative();
export const KJ_PER_KCAL = 4.184;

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

export const MealTypeSchema = z
  .enum(['breakfast', 'lunch', 'dinner', 'snack'])
  .optional()
  .catch(undefined);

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

export const AiNutritionLabelResultSchema = z.object({
  productName: z.string().min(1).default('包装食品'),
  basisType: z.enum(['per_100g', 'per_serving']).catch('per_100g'),
  basisLabel: z.string().default('每100g'),
  servingGrams: z.coerce.number().finite().positive().default(100),
  energyKjPerBasis: z.coerce.number().finite().nonnegative().optional(),
  caloriesPerBasis: num.default(0),
  proteinGPerBasis: num.default(0),
  carbsGPerBasis: num.default(0),
  fatGPerBasis: num.default(0),
  fiberGPerBasis: num.default(0),
  sodiumMgPerBasis: num.default(0),
  potassiumMgPerBasis: num.default(0),
  cleanLevel: z.enum(['clean', 'moderate', 'assassin']).catch('moderate'),
  assassinWarnings: z.array(z.string().min(1)).default([]),
  summaryTip: z.string().default('请结合实际摄入克数或份数换算入账')
});

export type AiNutritionLabelResult = z.infer<typeof AiNutritionLabelResultSchema>;

export const AiMenuComboSchema = z.object({
  title: z.string().min(1),
  portionNote: z.string().default('1人份优选搭配'),
  whyItFits: z.string().default('贴合今日剩余热量与蛋白质缺口'),
  merchantNote: z.string().default('少油少盐，免淋明油，酱汁分装'),
  calories: num,
  proteinG: num,
  carbsG: num,
  fatG: num,
  fiberG: num.default(0),
  sodiumMg: num.default(0),
  potassiumMg: num.default(0),
  items: z.array(AiMealSubItemSchema).default([])
});

export type AiMenuCombo = z.infer<typeof AiMenuComboSchema>;

export const AiMenuSniperResultSchema = z.object({
  sceneSummary: z.string().default('根据今日剩余营养缺口精选点菜方案'),
  recommendations: z.array(AiMenuComboSchema).min(1),
  landmines: z.array(z.string().min(1)).default([])
});

export type AiMenuSniperResult = z.infer<typeof AiMenuSniperResultSchema>;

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

const SuggestedPhaseSchema = z.object({
  type: z.enum(['cut', 'lean_bulk', 'maintain']),
  title: z.string().min(1),
  startDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  durationWeeks: z.coerce.number().int().min(2).max(52).default(12),
  startWeightKg: z.coerce.number().finite().positive(),
  targetWeightKg: z.coerce.number().finite().positive(),
  startBodyFatPercent: z.coerce.number().finite().min(3).max(60).optional(),
  targetBodyFatPercent: z.coerce.number().finite().min(3).max(60).optional()
});

const SuggestedMealSchema = z.object({
  title: z.string().min(1),
  portionNote: z.string().default('1份'),
  mealType: MealTypeSchema,
  timingTag: WorkoutTimingTagSchema.optional(),
  calories: num,
  proteinG: num,
  carbsG: num,
  fatG: num,
  fiberG: num.default(0),
  sodiumMg: num.default(0),
  potassiumMg: num.default(0),
  items: z.array(AiMealSubItemSchema).default([])
});

const SuggestedTemplateExerciseSchema = z.object({
  name: z.string().min(1),
  muscleGroup: z.string().optional(),
  defaultSets: z.coerce.number().int().min(1).max(12).default(4),
  defaultWeightKg: num.default(0),
  defaultReps: z.coerce.number().int().min(1).max(100).default(10),
  restSeconds: z.coerce.number().int().min(15).max(600).optional()
});

const SuggestedTemplateSchema = z.object({
  name: z.string().min(1),
  splitTag: z.string().min(1).default('AI 定制课表'),
  defaultDurationMinutes: z.coerce.number().int().min(15).max(180).default(50),
  exercises: z.array(SuggestedTemplateExerciseSchema).min(1)
});

const SuggestedCarbDaySchema = z.object({
  carbDayType: z.enum(['standard', 'high', 'medium', 'low'])
});

export interface CoachReplyWithActions {
  cleanText: string;
  suggestedGoals?: RecommendedGoals;
  suggestedPhase?: FitnessPhasePlan;
  suggestedMeal?: CoachSuggestedMeal;
  suggestedTemplate?: CoachSuggestedTemplate;
  suggestedCarbDay?: CarbDayType;
}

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

export function parseAiNutritionLabelResult(rawText: string): AiNutritionLabelResult {
  const obj = extractJsonObject(rawText);
  const parsed = AiNutritionLabelResultSchema.parse(obj);

  let caloriesPerBasis = parsed.caloriesPerBasis;
  const kj = parsed.energyKjPerBasis;

  if (kj !== undefined && kj > 0) {
    // Guard against LLM forgetting GB 28050 kJ -> kcal division and echoing kJ verbatim
    if (caloriesPerBasis <= 0 || Math.abs(caloriesPerBasis - kj) <= 2) {
      caloriesPerBasis = Math.round(kj / KJ_PER_KCAL);
    }
  }

  if (caloriesPerBasis <= 0) {
    caloriesPerBasis = Math.round(
      parsed.proteinGPerBasis * 4 + parsed.carbsGPerBasis * 4 + parsed.fatGPerBasis * 9
    );
  }

  return {
    ...parsed,
    caloriesPerBasis: Math.round(caloriesPerBasis)
  };
}

export function parseAiMenuSniperResult(rawText: string): AiMenuSniperResult {
  const obj = extractJsonObject(rawText);
  return AiMenuSniperResultSchema.parse(obj);
}

export function parseAiStrengthResult(rawText: string): AiStrengthResult {
  const obj = extractJsonObject(rawText);
  return AiStrengthResultSchema.parse(obj);
}

function extractFencedAction<S extends z.ZodTypeAny>(
  text: string,
  tag: string,
  schema: S
): { remaining: string; value?: z.output<S> } {
  const regex = new RegExp(`\`\`\`\\s*${tag}\\s*([\\s\\S]*?)\`\`\``, 'i');
  const match = text.match(regex);
  if (!match) {
    return { remaining: text };
  }
  const remaining = text.replace(regex, '');
  try {
    const rawJson = match[1].trim();
    const firstBrace = rawJson.indexOf('{');
    const lastBrace = rawJson.lastIndexOf('}');
    const slice =
      firstBrace !== -1 && lastBrace > firstBrace
        ? rawJson.slice(firstBrace, lastBrace + 1)
        : rawJson;
    const value = schema.parse(JSON.parse(slice)) as z.output<S>;
    return { remaining, value };
  } catch {
    return { remaining };
  }
}

export function parseCoachReplyWithActions(
  rawText: string,
  defaultDateStr?: string
): CoachReplyWithActions {
  let working = rawText;

  const goalsRes = extractFencedAction(working, 'califit-goals', SuggestedGoalsSchema);
  working = goalsRes.remaining;

  const phaseRes = extractFencedAction(working, 'califit-phase', SuggestedPhaseSchema);
  working = phaseRes.remaining;

  const mealRes = extractFencedAction(working, 'califit-meal', SuggestedMealSchema);
  working = mealRes.remaining;

  const templateRes = extractFencedAction(working, 'califit-template', SuggestedTemplateSchema);
  working = templateRes.remaining;

  const carbDayRes = extractFencedAction(working, 'califit-carb-day', SuggestedCarbDaySchema);
  working = carbDayRes.remaining;

  const suggestedPhase: FitnessPhasePlan | undefined = phaseRes.value
    ? {
        ...phaseRes.value,
        startDate: phaseRes.value.startDate ?? defaultDateStr ?? getTodayDateStr()
      }
    : undefined;

  return {
    cleanText: working.replace(/\n{3,}/g, '\n\n').trim(),
    suggestedGoals: goalsRes.value,
    suggestedPhase,
    suggestedMeal: mealRes.value,
    suggestedTemplate: templateRes.value,
    suggestedCarbDay: carbDayRes.value?.carbDayType
  };
}

export function parseCoachReplyWithOptionalGoals(rawText: string): {
  cleanText: string;
  suggestedGoals?: RecommendedGoals;
} {
  const parsed = parseCoachReplyWithActions(rawText);
  return {
    cleanText: parsed.cleanText,
    suggestedGoals: parsed.suggestedGoals
  };
}

export function stripCoachActionBlocksForStreamPreview(partialText: string): string {
  // Remove completed califit-* fenced blocks
  let cleaned = partialText.replace(
    /```\s*califit-(?:goals|phase|meal|template|carb-day)\b[\s\S]*?```/gi,
    ''
  );
  // Hide an in-progress trailing ```califit-... fence so raw JSON does not flicker during SSE
  cleaned = cleaned.replace(
    /```\s*califit(?:-(?:goals|phase|meal|template|carb-day)?)?[\s\S]*$/i,
    ''
  );
  return cleaned.replace(/\n{3,}/g, '\n\n').trim();
}
