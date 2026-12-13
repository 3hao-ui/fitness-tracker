import type { DailyEnergySummary } from '../domain/energy';
import type {
  AiConfig,
  ChatMessage,
  RecommendedGoals,
  UserProfile
} from '../types/models';
import type { CompressedMealPhoto } from './imageCompressor';
import {
  type AiCustomRecipeResult,
  type AiMealResult,
  type AiStrengthResult,
  parseAiCustomRecipeResult,
  parseAiMealResult,
  parseAiStrengthResult,
  parseCoachReplyWithOptionalGoals
} from './schemas';

interface AdapterMessage {
  role: 'user' | 'assistant';
  text: string;
  photo?: CompressedMealPhoto;
}

interface CallAiOptions {
  systemPrompt: string;
  messages: AdapterMessage[];
  hasPhoto?: boolean;
  temperature?: number;
  timeoutMs?: number;
}

function translateHttpError(status: number, detail?: string): Error {
  if (status === 401 || status === 403) {
    return new Error('API Key 无效或无访问权限，请检查密钥是否正确');
  }
  if (status === 402 || status === 429) {
    return new Error('API 请求频率超限或账户余额不足，请稍后重试或检查额度');
  }
  if (status === 404) {
    return new Error('接口地址或模型名称不存在，请检查 Base URL 与模型名称配置');
  }
  if (status >= 500) {
    return new Error('AI 服务端暂时不可用，请稍后重试');
  }
  const suffix = detail ? `：${detail}` : '';
  return new Error(`AI 接口请求失败（HTTP ${status}）${suffix}`);
}

async function extractErrorDetail(res: Response): Promise<string | undefined> {
  try {
    const body = (await res.json()) as {
      error?: { message?: string } | string;
      message?: string;
    };
    if (typeof body.error === 'string') return body.error;
    if (body.error?.message) return body.error.message;
    if (body.message) return body.message;
  } catch {
    // Ignore non-JSON error body
  }
  return undefined;
}

function validateAiRequest(ai: AiConfig, hasPhoto: boolean): {
  apiKey: string;
  baseUrl: string;
  model: string;
} {
  const apiKey = ai.apiKey.trim();
  if (!apiKey) {
    throw new Error('尚未配置 AI API Key，请前往「设置」页配置后再使用');
  }

  const baseUrl = ai.baseUrl.trim().replace(/\/+$/, '');
  if (!baseUrl) {
    throw new Error('尚未配置 AI 接口地址（Base URL），请前往「设置」页检查配置');
  }

  if (hasPhoto && !ai.visionModel.trim()) {
    throw new Error(
      '当前配置的模型不支持图片识别，请在设置中切换支持视觉的模型（如通义千问 Qwen-VL 或 Gemini），或仅输入文字描述'
    );
  }

  const model = (hasPhoto ? ai.visionModel : ai.textModel).trim();
  if (!model) {
    throw new Error('尚未配置 AI 模型名称，请前往「设置」页检查配置');
  }

  return { apiKey, baseUrl, model };
}

function extractOpenAiContent(data: unknown): string {
  const parsed = data as {
    choices?: Array<{
      message?: {
        content?:
          | string
          | Array<{ type?: string; text?: string }>;
      };
    }>;
  };
  const content = parsed.choices?.[0]?.message?.content;
  if (typeof content === 'string') {
    return content;
  }
  if (Array.isArray(content)) {
    return content
      .map((part) => (typeof part.text === 'string' ? part.text : ''))
      .join('');
  }
  return '';
}

function extractGeminiContent(data: unknown): string {
  const parsed = data as {
    candidates?: Array<{
      content?: {
        parts?: Array<{ text?: string }>;
      };
    }>;
  };
  const parts = parsed.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return '';
  return parts
    .map((part) => (typeof part.text === 'string' ? part.text : ''))
    .join('');
}

async function callAiModel(ai: AiConfig, options: CallAiOptions): Promise<string> {
  const hasPhoto = Boolean(
    options.hasPhoto || options.messages.some((m) => Boolean(m.photo))
  );
  const { apiKey, baseUrl, model } = validateAiRequest(ai, hasPhoto);
  const temperature = options.temperature ?? 0.3;
  const timeoutMs = options.timeoutMs ?? 60_000;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    let response: Response;

    if (ai.provider === 'gemini') {
      const normalizedModel = model.replace(/^models\//, '');
      const url = `${baseUrl}/models/${normalizedModel}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const contents = options.messages.map((msg) => {
        const parts: Array<
          | { text: string }
          | { inline_data: { mime_type: string; data: string } }
        > = [];
        if (msg.text) {
          parts.push({ text: msg.text });
        }
        if (msg.photo) {
          parts.push({
            inline_data: {
              mime_type: msg.photo.mimeType,
              data: msg.photo.base64Payload
            }
          });
        }
        return {
          role: msg.role === 'assistant' ? 'model' : 'user',
          parts
        };
      });

      response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          system_instruction: {
            parts: [{ text: options.systemPrompt }]
          },
          contents,
          generationConfig: {
            temperature
          }
        }),
        signal: controller.signal
      });
    } else {
      const url = `${baseUrl}/chat/completions`;
      const messages = [
        { role: 'system' as const, content: options.systemPrompt },
        ...options.messages.map((msg) => {
          if (msg.photo) {
            return {
              role: msg.role,
              content: [
                { type: 'text' as const, text: msg.text },
                {
                  type: 'image_url' as const,
                  image_url: { url: msg.photo.aiImageDataUrl }
                }
              ]
            };
          }
          return {
            role: msg.role,
            content: msg.text
          };
        })
      ];

      response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model,
          temperature,
          messages
        }),
        signal: controller.signal
      });
    }

    if (!response.ok) {
      const detail = await extractErrorDetail(response);
      throw translateHttpError(response.status, detail);
    }

    const data: unknown = await response.json();
    const text =
      ai.provider === 'gemini'
        ? extractGeminiContent(data)
        : extractOpenAiContent(data);

    if (!text.trim()) {
      throw new Error('AI 返回内容为空，请稍后重试');
    }

    return text.trim();
  } catch (err) {
    if (err instanceof Error) {
      if (err.name === 'AbortError') {
        throw new Error('AI 请求超时，请检查网络连接或稍后重试');
      }
      if (
        err instanceof TypeError ||
        /failed to fetch|networkerror|load failed/i.test(err.message)
      ) {
        throw new Error(
          '无法连接到 AI 服务，请检查网络连接、Base URL 配置或跨域限制'
        );
      }
      throw err;
    }
    throw new Error('调用 AI 服务时发生未知错误，请稍后重试');
  } finally {
    clearTimeout(timer);
  }
}

export async function testAiConnection(ai: AiConfig): Promise<string> {
  return callAiModel(ai, {
    systemPrompt: '你是连接测试助手，请简短回复。',
    messages: [{ role: 'user', text: '请仅回复：连接成功' }],
    temperature: 0,
    timeoutMs: 20_000
  });
}

const MEAL_ANALYSIS_SYSTEM_PROMPT = `你是一位擅长健美备赛精算、中国家庭烹饪与外卖营养分析的专业注册营养师。
请根据用户提供的文字描述和/或食物照片，精确估算该餐的热量（千卡 kcal）、三大营养素（蛋白质、碳水化合物、脂肪，单位克 g）、膳食纤维（fiberG，单位克 g）、钠含量（sodiumMg，单位毫克 mg）以及钾含量（potassiumMg，单位毫克 mg）。

特别注意事项（备赛生重、中式家常菜、油盐酱料与钠钾含量）：
1. 严格区分「生重/干重」与「熟重」：当用户明确提到生重或干重（如“200g生鸡胸+1g盐+5g橄榄油”“75g生大米”“150g生牛霖”）时，必须按生重可食部标准数据计算（切勿按熟重误算），并在对应条目名称或 amountDesc 中标明「生重」；未说明时按常规熟食/成品估算。
2. 必须评估并单独拆出烹调用油与高钠调味料（如「食用油」「橄榄油」「食盐」「生抽」「蚝油」「豆瓣酱」等）：
   - 区分“0油水煮/备赛餐”“少油家常”“普通炒菜”“外卖重油/红烧/油炸”对脂肪和热量的显著影响。
   - 精确换算调味料钠含量（参考：1g 食盐 ≈ 393mg 钠，5g 生抽 ≈ 310mg 钠，10g 蚝油 ≈ 430mg 钠；生肉/生蔬菜仅含天然本底钠），并同步估算食材的钾含量（potassiumMg，如土豆/红薯/菠菜/口蘑/瘦肉鱼类为高钾食材，纯油/精制食盐钾为 0）。
3. 结合常见中式碗盘大小估算食材净重（如一盘约250-300g、一碗熟米饭约150-200g），并在 portionNote 中注明总份量估计。
4. 在 items 数组中列出主要食材及烹调用油/盐酱的营养明细，使各项热量、营养素、sodiumMg 与 potassiumMg 之和与顶层汇总基本一致。

输出格式要求：
只返回严格合法的 JSON 对象（不要输出多余解释），结构如下：
{
  "title": "菜品或本餐简短名称",
  "portionNote": "估算份量说明，如：200g生鸡胸+5g橄榄油+1g食盐",
  "calories": 281,
  "proteinG": 46.2,
  "carbsG": 0,
  "fatG": 8.8,
  "fiberG": 0,
  "sodiumMg": 523,
  "potassiumMg": 660,
  "items": [
    {
      "name": "鸡胸肉(生重)",
      "amountDesc": "200g(生重)",
      "calories": 236,
      "proteinG": 46.2,
      "carbsG": 0,
      "fatG": 3.8,
      "sodiumMg": 130,
      "potassiumMg": 660
    },
    {
      "name": "特级初榨橄榄油",
      "amountDesc": "5g",
      "calories": 45,
      "proteinG": 0,
      "carbsG": 0,
      "fatG": 5,
      "sodiumMg": 0,
      "potassiumMg": 0
    },
    {
      "name": "食盐",
      "amountDesc": "1g",
      "calories": 0,
      "proteinG": 0,
      "carbsG": 0,
      "fatG": 0,
      "sodiumMg": 393,
      "potassiumMg": 0
    }
  ]
}`;

export async function analyzeMealWithAi(
  ai: AiConfig,
  params: { description: string; photo?: CompressedMealPhoto }
): Promise<AiMealResult> {
  const desc = params.description.trim();
  if (!desc && !params.photo) {
    throw new Error('请输入餐食描述或上传一张食物照片');
  }

  const userText = desc
    ? `请分析这顿餐食的营养成分：${desc}`
    : '请识别照片中的食物并拆解食材与烹调用油的热量和三大营养素。';

  const raw = await callAiModel(ai, {
    systemPrompt: MEAL_ANALYSIS_SYSTEM_PROMPT,
    messages: [{ role: 'user', text: userText, photo: params.photo }],
    hasPhoto: Boolean(params.photo),
    temperature: 0.2
  });

  return parseAiMealResult(raw);
}

const CUSTOM_PREP_RECIPE_SYSTEM_PROMPT = `你是一位 IFBB Pro 备赛营养师兼中式减脂料理主厨。
请根据用户冰箱现有食材、期望场景以及今日剩余蛋白质/碳水/脂肪/钠缺口，设计一道「不干不柴、操作简单、严格贴合备赛生重与控油控钠」的单人份备赛食谱。

核心要求：
1. 食材重量以「生重/干重」和「精确克数调味料」为主，尽量贴合用户的单餐合理目标与今日剩余缺口（若剩余钠较低，务必用柠檬汁、黑胡椒、蒜末、醋等低钠方式提鲜）。
2. 提供 1 句核心防柴提香技巧（antiDryTip）和 3~4 步简洁可落地的烹饪步骤（steps）。
3. timingTag 仅允许取值之一：'regular' | 'pre_workout' | 'post_workout' | 'before_bed'。
4. items 数组中列出每种食材与调味料的精确克数（amountDesc）和营养明细（calories, proteinG, carbsG, fatG, sodiumMg, potassiumMg），各项之和与顶层汇总基本一致。

输出格式要求：
只返回严格合法的 JSON 对象（不要输出多余解释），结构如下：
{
  "title": "食谱名称",
  "antiDryTip": "一句话防柴提香秘诀",
  "steps": ["步骤1", "步骤2", "步骤3"],
  "timingTag": "post_workout",
  "portionNote": "生重与调味料简要清单",
  "calories": 480,
  "proteinG": 48,
  "carbsG": 60,
  "fatG": 4.5,
  "sodiumMg": 320,
  "potassiumMg": 920,
  "items": [
    {
      "name": "鸡胸肉(生重)",
      "amountDesc": "200g(生重)",
      "calories": 236,
      "proteinG": 46.2,
      "carbsG": 0,
      "fatG": 3.8,
      "sodiumMg": 130,
      "potassiumMg": 660
    }
  ]
}`;

export async function generateCustomPrepRecipeWithAi(
  ai: AiConfig,
  params: {
    fridgeIngredients: string;
    scenarioLabel: string;
    remainingProteinG: number;
    remainingCarbsG: number;
    remainingFatG: number;
    remainingSodiumMg: number;
  }
): Promise<AiCustomRecipeResult> {
  const ingredients = params.fridgeIngredients.trim();
  if (!ingredients) {
    throw new Error('请先输入冰箱里现有的食材再生成专属备赛食谱');
  }

  const userPrompt = `冰箱现有食材：${ingredients}
期望用餐场景：${params.scenarioLabel}
今日剩余营养缺口：
- 剩余蛋白质：${Math.round(params.remainingProteinG * 10) / 10} g
- 剩余碳水：${Math.round(params.remainingCarbsG * 10) / 10} g
- 剩余脂肪：${Math.round(params.remainingFatG * 10) / 10} g
- 剩余钠预算：${Math.round(params.remainingSodiumMg)} mg

请按上述条件定制一道精准生重备赛食谱并返回 JSON。`;

  const raw = await callAiModel(ai, {
    systemPrompt: CUSTOM_PREP_RECIPE_SYSTEM_PROMPT,
    messages: [{ role: 'user', text: userPrompt }],
    temperature: 0.4
  });

  return parseAiCustomRecipeResult(raw);
}

const WORKOUT_PARSE_SYSTEM_PROMPT = `你是一位专业的健身力量训练记录解析助手。
请将用户用自然语言描述的中文健身/力量训练笔记，解析为结构化的训练动作与每组重量、次数记录。

解析规则：
1. 将缩写如“60kg 4x10”或“60公斤4组每组10次”展开为 sets 数组中对应的 4 个对象 [{ "weightKg": 60, "reps": 10 }, ...]。
2. 自重动作（如引体向上、俯卧撑、卷腹）若未说明负重，weightKg 填 0。
3. 合理推算训练总时长 durationMinutes（正整数，若未提及则按总组数估算，如每组含休息约 2.5~3 分钟，默认 45）。
4. 合理给出 metValue（范围 2.5 ~ 12，例如：下肢复合大重量深蹲/硬拉约 5.8，上肢复合卧推/划船约 4.8，中小肌群孤立或轻重量约 3.8）。
5. 为每个动作标注中文肌群名称 muscleGroup（如：胸部、背部、腿部、肩部、手臂、核心）。

输出格式要求：
只返回严格合法的 JSON 对象（不要输出多余解释），结构如下：
{
  "title": "训练主题，如：胸+三头力量训练",
  "durationMinutes": 50,
  "metValue": 4.8,
  "exercises": [
    {
      "name": "平板杠铃卧推",
      "muscleGroup": "胸部",
      "sets": [
        { "weightKg": 60, "reps": 10 },
        { "weightKg": 60, "reps": 10 }
      ]
    }
  ]
}`;

export async function parseWorkoutWithAi(
  ai: AiConfig,
  description: string
): Promise<AiStrengthResult> {
  const desc = description.trim();
  if (!desc) {
    throw new Error('请输入训练内容描述后再进行 AI 解析');
  }

  const raw = await callAiModel(ai, {
    systemPrompt: WORKOUT_PARSE_SYSTEM_PROMPT,
    messages: [{ role: 'user', text: `请解析本次训练记录：${desc}` }],
    temperature: 0.2
  });

  return parseAiStrengthResult(raw);
}

const ACTIVITY_LABELS: Record<UserProfile['activityLevel'], string> = {
  sedentary: '久坐少动',
  light: '轻度活动',
  moderate: '中度活动',
  active: '高强度活动'
};

const GOAL_LABELS: Record<UserProfile['goalType'], string> = {
  fat_loss: '减脂',
  maintain: '维持体重',
  muscle_gain: '增肌'
};

function buildCoachSystemPrompt(
  profile?: UserProfile,
  dailySummary?: DailyEnergySummary
): string {
  const sections: string[] = [
    '你是 CaliFit「热量账本」的个人健身与营养教练。请用温和、专业、简洁的中文回答用户问题，并优先结合中式日常饮食与可行性给出具体建议。'
  ];

  if (profile) {
    const genderLabel = profile.gender === 'male' ? '男' : '女';
    sections.push(
      `【用户身体档案与当前目标】
- 性别：${genderLabel}，年龄：${profile.age} 岁，身高：${profile.heightCm} cm，体重：${profile.weightKg} kg
- 日常活动水平：${ACTIVITY_LABELS[profile.activityLevel]}，健身目标：${GOAL_LABELS[profile.goalType]}
- 当前每日目标：热量 ${profile.targetCalories} kcal｜蛋白质 ${profile.targetProteinG} g｜碳水 ${profile.targetCarbsG} g｜脂肪 ${profile.targetFatG} g
- 运动消耗计入热量预算：${profile.includeWorkoutInBudget ? '已开启' : '未开启'}`
    );
  }

  if (dailySummary) {
    const proteinTarget = profile ? ` / 目标 ${profile.targetProteinG}g` : '';
    const carbsTarget = profile ? ` / 目标 ${profile.targetCarbsG}g` : '';
    const fatTarget = profile ? ` / 目标 ${profile.targetFatG}g` : '';
    sections.push(
      `【今日实时热量与营养汇总】
- 基础代谢 BMR：${dailySummary.bmr} kcal，基础日常消耗 TDEE：${dailySummary.baseTdee} kcal
- 今日已摄入：${dailySummary.intakeCalories} kcal，今日运动消耗：${dailySummary.workoutCalories} kcal，总消耗：${dailySummary.totalBurnedCalories} kcal
- 今日剩余可用热量预算：${dailySummary.remainingCalories} kcal，当前净热量缺口：${dailySummary.netDeficit} kcal
- 今日已摄入营养素：蛋白质 ${dailySummary.proteinG}g${proteinTarget}，碳水 ${dailySummary.carbsG}g${carbsTarget}，脂肪 ${dailySummary.fatG}g${fatTarget}
- 今日力量训练总容量：${dailySummary.totalStrengthVolumeKg} kg`
    );
  }

  sections.push(
    `【输出规则】
当你为用户制定新的或调整后的每日热量与三大营养素目标方案时，请在回复末尾额外附带一个 \`\`\`califit-goals 代码块（纯 JSON，字段必须是正数），以便应用生成“一键应用此目标”按钮；如果只是普通问答、点评餐食或聊天，不需要输出该代码块：
\`\`\`califit-goals
{"bmr":1700,"baseTdee":2300,"targetCalories":1850,"targetProteinG":140,"targetCarbsG":190,"targetFatG":58}
\`\`\``
  );

  return sections.join('\n\n');
}

export async function askNutritionCoach(
  ai: AiConfig,
  params: {
    profile?: UserProfile;
    dailySummary?: DailyEnergySummary;
    history: ChatMessage[];
    userPrompt: string;
  }
): Promise<{ cleanText: string; suggestedGoals?: RecommendedGoals }> {
  const prompt = params.userPrompt.trim();
  if (!prompt) {
    throw new Error('请输入想咨询的问题');
  }

  const recentHistory: AdapterMessage[] = params.history
    .slice(-12)
    .map((msg) => ({
      role: msg.role,
      text: msg.content
    }));

  const raw = await callAiModel(ai, {
    systemPrompt: buildCoachSystemPrompt(params.profile, params.dailySummary),
    messages: [...recentHistory, { role: 'user', text: prompt }],
    temperature: 0.6
  });

  return parseCoachReplyWithOptionalGoals(raw);
}
