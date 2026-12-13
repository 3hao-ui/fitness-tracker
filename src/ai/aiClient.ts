import type { DailyEnergySummary } from '../domain/energy';
import type { AiConfig, ChatMessage, UserProfile } from '../types/models';
import type { CompressedMealPhoto } from './imageCompressor';
import {
  type AiCustomRecipeResult,
  type AiMealResult,
  type AiMenuSniperResult,
  type AiNutritionLabelResult,
  type AiPhysiqueAssessmentResult,
  type AiQuickLogBundle,
  type AiStrengthResult,
  type AiWorkoutSplitPlanResult,
  type CoachReplyWithActions,
  parseAiCustomRecipeResult,
  parseAiMealResult,
  parseAiMenuSniperResult,
  parseAiNutritionLabelResult,
  parseAiPhysiqueAssessmentResult,
  parseAiQuickLogBundle,
  parseAiStrengthResult,
  parseAiWorkoutSplitPlanResult,
  parseCoachReplyWithActions,
  stripCoachActionBlocksForStreamPreview
} from './schemas';

interface AdapterMessage {
  role: 'user' | 'assistant';
  text: string;
  photo?: CompressedMealPhoto;
  photos?: CompressedMealPhoto[];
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
        content?: string | Array<{ type?: string; text?: string }>;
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

function extractOpenAiStreamDelta(data: unknown): string {
  const parsed = data as {
    choices?: Array<{
      delta?: {
        content?: string | Array<{ type?: string; text?: string }>;
      };
      message?: {
        content?: string | Array<{ type?: string; text?: string }>;
      };
    }>;
  };
  const deltaContent = parsed.choices?.[0]?.delta?.content ?? parsed.choices?.[0]?.message?.content;
  if (typeof deltaContent === 'string') {
    return deltaContent;
  }
  if (Array.isArray(deltaContent)) {
    return deltaContent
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

function collectMessagePhotos(msg: AdapterMessage): CompressedMealPhoto[] {
  const list: CompressedMealPhoto[] = [];
  if (msg.photo) list.push(msg.photo);
  if (msg.photos && msg.photos.length > 0) list.push(...msg.photos);
  return list;
}

function buildGeminiContents(messages: AdapterMessage[]) {
  return messages.map((msg) => {
    const parts: Array<
      | { text: string }
      | { inline_data: { mime_type: string; data: string } }
    > = [];
    if (msg.text) {
      parts.push({ text: msg.text });
    }
    for (const photo of collectMessagePhotos(msg)) {
      parts.push({
        inline_data: {
          mime_type: photo.mimeType,
          data: photo.base64Payload
        }
      });
    }
    return {
      role: msg.role === 'assistant' ? 'model' : 'user',
      parts
    };
  });
}

function buildOpenAiMessages(systemPrompt: string, messages: AdapterMessage[]) {
  return [
    { role: 'system' as const, content: systemPrompt },
    ...messages.map((msg) => {
      const photos = collectMessagePhotos(msg);
      if (photos.length > 0) {
        return {
          role: msg.role,
          content: [
            { type: 'text' as const, text: msg.text },
            ...photos.map((photo) => ({
              type: 'image_url' as const,
              image_url: { url: photo.aiImageDataUrl }
            }))
          ]
        };
      }
      return {
        role: msg.role,
        content: msg.text
      };
    })
  ];
}

async function callAiModel(ai: AiConfig, options: CallAiOptions): Promise<string> {
  const hasPhoto = Boolean(
    options.hasPhoto || options.messages.some((m) => collectMessagePhotos(m).length > 0)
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
      response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          system_instruction: {
            parts: [{ text: options.systemPrompt }]
          },
          contents: buildGeminiContents(options.messages),
          generationConfig: {
            temperature
          }
        }),
        signal: controller.signal
      });
    } else {
      const url = `${baseUrl}/chat/completions`;
      response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model,
          temperature,
          messages: buildOpenAiMessages(options.systemPrompt, options.messages)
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

async function streamAiModel(
  ai: AiConfig,
  options: CallAiOptions,
  onTextDelta?: (accumulatedText: string) => void
): Promise<string> {
  const hasPhoto = Boolean(
    options.hasPhoto || options.messages.some((m) => collectMessagePhotos(m).length > 0)
  );
  const { apiKey, baseUrl, model } = validateAiRequest(ai, hasPhoto);
  const temperature = options.temperature ?? 0.6;
  const timeoutMs = options.timeoutMs ?? 90_000;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let accumulated = '';

  try {
    let response: Response;

    if (ai.provider === 'gemini') {
      const normalizedModel = model.replace(/^models\//, '');
      const url = `${baseUrl}/models/${normalizedModel}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey)}`;
      response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          system_instruction: {
            parts: [{ text: options.systemPrompt }]
          },
          contents: buildGeminiContents(options.messages),
          generationConfig: {
            temperature
          }
        }),
        signal: controller.signal
      });
    } else {
      const url = `${baseUrl}/chat/completions`;
      response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model,
          temperature,
          stream: true,
          messages: buildOpenAiMessages(options.systemPrompt, options.messages)
        }),
        signal: controller.signal
      });
    }

    if (!response.ok) {
      // Fallback to non-streaming if relay/proxy doesn't support stream endpoints
      if (response.status === 400 || response.status === 404 || response.status === 405) {
        clearTimeout(timer);
        const fallbackText = await callAiModel(ai, options);
        onTextDelta?.(fallbackText);
        return fallbackText;
      }
      const detail = await extractErrorDetail(response);
      throw translateHttpError(response.status, detail);
    }

    const contentType = response.headers.get('content-type') ?? '';
    if (!response.body || contentType.includes('application/json')) {
      const data: unknown = await response.json();
      const text =
        ai.provider === 'gemini'
          ? extractGeminiContent(data)
          : extractOpenAiContent(data);
      if (!text.trim()) {
        throw new Error('AI 返回内容为空，请稍后重试');
      }
      onTextDelta?.(text.trim());
      return text.trim();
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';

    const processLine = (rawLine: string): boolean => {
      const line = rawLine.trim();
      if (!line || line.startsWith(':')) return false;
      if (!line.startsWith('data:')) return false;

      const payload = line.slice(5).trim();
      if (!payload) return false;
      if (payload === '[DONE]') return true;

      try {
        const parsed: unknown = JSON.parse(payload);
        const delta =
          ai.provider === 'gemini'
            ? extractGeminiContent(parsed)
            : extractOpenAiStreamDelta(parsed);
        if (delta) {
          accumulated += delta;
          onTextDelta?.(accumulated);
        }
      } catch {
        // Ignore partial or non-JSON keepalive SSE frames
      }
      return false;
    };

    let doneReading = false;
    while (!doneReading) {
      const chunk = await reader.read();
      doneReading = chunk.done;
      if (chunk.value) {
        buffer += decoder.decode(chunk.value, { stream: true });
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() ?? '';
        for (const line of lines) {
          const isDoneMarker = processLine(line);
          if (isDoneMarker) {
            doneReading = true;
            break;
          }
        }
      }
    }

    buffer += decoder.decode();
    if (buffer.trim()) {
      for (const line of buffer.split(/\r?\n/)) {
        processLine(line);
      }
    }

    if (!accumulated.trim()) {
      // Fallback to non-stream once if stream returned empty body
      clearTimeout(timer);
      const fallbackText = await callAiModel(ai, options);
      onTextDelta?.(fallbackText);
      return fallbackText;
    }

    return accumulated.trim();
  } catch (err) {
    if (accumulated.trim()) {
      return accumulated.trim();
    }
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
4. 在 items 数组中列出主要食材及烹调用油/盐酱的营养明细，使各项热量、营养素、fiberG、sodiumMg 与 potassiumMg 之和与顶层汇总基本一致。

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
      "fiberG": 0,
      "sodiumMg": 130,
      "potassiumMg": 660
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

const MEAL_REFINE_SYSTEM_PROMPT = `你是一位专业的健身备赛与中餐营养精算师。
用户已经获得了一份初始 AI 识菜 JSON 结果，现在提出了一句「纠偏/微调指令」（如“我是空气炸锅0油做的”“其实我只吃了一半”“去皮吃的”“汤底没喝”“米饭其实是生重80g”）。
请严格基于原 JSON 数据与用户的修正说明，精准重新计算每一项食材、烹调用油与调味料的 calories、proteinG、carbsG、fatG、fiberG、sodiumMg、potassiumMg，以及更新后的 title、portionNote 和顶层汇总（保证顶层汇总与 items 之和一致）。
只返回严格合法的 JSON 对象（与原结构一致，不要输出任何额外解释）。`;

export async function refineMealWithAi(
  ai: AiConfig,
  params: {
    previousResult: AiMealResult;
    instruction: string;
    photo?: CompressedMealPhoto;
  }
): Promise<AiMealResult> {
  const instruction = params.instruction.trim();
  if (!instruction) {
    throw new Error('请输入需要微调的说明');
  }

  const userPrompt = `原始识菜 JSON：
${JSON.stringify(params.previousResult, null, 2)}

用户追问微调指令：${instruction}

请根据指令精准重算并返回更新后的完整 JSON。`;

  const raw = await callAiModel(ai, {
    systemPrompt: MEAL_REFINE_SYSTEM_PROMPT,
    messages: [{ role: 'user', text: userPrompt, photo: params.photo }],
    hasPhoto: Boolean(params.photo),
    temperature: 0.15
  });

  return parseAiMealResult(raw);
}

const NUTRITION_LABEL_SYSTEM_PROMPT = `你是一位精通中国国家标准 GB 28050《预包装食品营养标签通则》的运动营养师与“配料表刺客”审查专家。
请识别用户拍摄/粘贴的包装食品「营养成分表」与「配料表」，提取基准营养素并精准将千焦（kJ）换算为千卡（kcal）。

核心规则：
1. 识别基准单位 basisType：'per_100g'（每100g/每100ml）或 'per_serving'（每份Xg），在 basisLabel 中写清（如“每100g”或“每份(45g)”），在 servingGrams 中填单份/基准克数（纯每100g且未标单份时填 100）。
2. 千焦换算千卡：中国包装表能量单位通常为千焦（kJ），必须准确提取 energyKjPerBasis，并严格按「千卡 kcal = 千焦 kJ ÷ 4.184」四舍五入填入 caloriesPerBasis（切勿把千焦直接当成千卡！）。若包装已标千卡，直接采用千卡。
3. 精准提取 proteinGPerBasis、carbsGPerBasis、fatGPerBasis、fiberGPerBasis、sodiumMgPerBasis（若只给了钠 %NRV，按 100% NRV = 2000mg 钠换算）以及 potassiumMgPerBasis（无则填 0）。
4. 审查配料表刺客，给出 cleanLevel：
   - 'clean'：配料极简、高蛋白低脂无添加糖/反式脂肪/过量钠；
   - 'moderate'：常规零食/方便食品，热量或钠需控量；
   - 'assassin'：存在明显减脂刺客（如：氢化植物油/起酥油/植脂末/代可可脂等反式脂肪风险；白砂糖/果葡糖浆/麦芽糊精/浓缩果汁排在前三位；“伪全麦”小麦粉排第一；高钠腌制每100g钠>800mg；高油膨化/蛋白棒靠胶原蛋白肽凑数等）。
   并在 assassinWarnings 数组中用简短中文逐条点出隐患（若配料干净可返回空数组 []），在 summaryTip 中给一句接地气的健身控量建议。

输出格式要求：
只返回严格合法的 JSON 对象，结构如下：
{
  "productName": "食品名称",
  "basisType": "per_100g",
  "basisLabel": "每100g",
  "servingGrams": 50,
  "energyKjPerBasis": 1850,
  "caloriesPerBasis": 442,
  "proteinGPerBasis": 8.5,
  "carbsGPerBasis": 58.2,
  "fatGPerBasis": 18.4,
  "fiberGPerBasis": 3.1,
  "sodiumMgPerBasis": 680,
  "potassiumMgPerBasis": 0,
  "cleanLevel": "assassin",
  "assassinWarnings": ["配料含起酥油（隐形饱和脂/反式脂风险）", "白砂糖靠前，升糖快"],
  "summaryTip": "能量密度较高，减脂期建议单次控制在 30g 以内"
}`;

export async function scanNutritionLabelWithAi(
  ai: AiConfig,
  params: { labelText: string; photo?: CompressedMealPhoto }
): Promise<AiNutritionLabelResult> {
  const text = params.labelText.trim();
  if (!text && !params.photo) {
    throw new Error('请上传包装营养成分表/配料表照片，或粘贴营养表文字');
  }

  const userPrompt = text
    ? `请解析以下包装食品的营养成分表与配料表，换算 kJ 到 kcal 并审查配料刺客：\n${text}`
    : '请识别照片中的包装营养成分表与配料表，精准换算 kJ 为 kcal 并审查配料表刺客。';

  const raw = await callAiModel(ai, {
    systemPrompt: NUTRITION_LABEL_SYSTEM_PROMPT,
    messages: [{ role: 'user', text: userPrompt, photo: params.photo }],
    hasPhoto: Boolean(params.photo),
    temperature: 0.15
  });

  return parseAiNutritionLabelResult(raw);
}

const MENU_SNIPER_SYSTEM_PROMPT = `你是一位专精中式外卖（美团/饿了么/轻食/烧腊/川湘菜/麻辣烫/快餐）与餐厅聚餐的「点菜狙击手」注册营养师。
请结合用户提供的菜单截图/照片或菜名列表，严格对照用户【今日实时剩余热量、蛋白质、碳水、脂肪与钠额度】，从菜单中狙击挑选出最契合的 2~3 套点菜组合方案，并列出菜单上最容易踩雷的“热量/重油高钠刺客菜”。

核心要求：
1. recommendations 必须给出 2~3 套可直接下单的真实组合（单人份），贴合今日剩余蛋白缺口和热量/钠上限，且估算必须诚实计入外食常规用油和钠含量。
2. 每套方案必须附带一条实用、客气、可直接复制给外卖骑手或商家的 merchantNote（如：“白切鸡去皮、免淋明油、姜蓉酱油单独分装、米饭减半”）。
3. 每套方案必须给出 items 明细，便于用户点击后一键直接记入饮食账单。
4. landmines 列出该菜单/品类中最易发胖或钠爆表的 2~4 道避雷菜，并附一句原因。

输出格式要求：
只返回严格合法的 JSON 对象，结构如下：
{
  "sceneSummary": "一句话总结本餐外食策略",
  "recommendations": [
    {
      "title": "优选方案名称（如：去皮白切鸡+半碗饭+白灼菜心）",
      "portionNote": "份量说明",
      "whyItFits": "为什么契合你今天的剩余营养缺口",
      "merchantNote": "去皮、免淋明油、酱汁分装、米饭减半",
      "calories": 495,
      "proteinG": 44,
      "carbsG": 52,
      "fatG": 11,
      "fiberG": 3.5,
      "sodiumMg": 620,
      "potassiumMg": 760,
      "items": [
        {
          "name": "去皮白切鸡",
          "amountDesc": "150g",
          "calories": 248,
          "proteinG": 38,
          "carbsG": 0,
          "fatG": 9.5,
          "fiberG": 0,
          "sodiumMg": 260,
          "potassiumMg": 420
        }
      ]
    }
  ],
  "landmines": ["隆江猪脚饭：肥皮与卤汁油脂和钠极高", "脆皮烧鸭：鸭皮脂肪含量惊人"]
}`;

export async function snipeMenuWithAi(
  ai: AiConfig,
  params: {
    menuText: string;
    photo?: CompressedMealPhoto;
    goalType: UserProfile['goalType'];
    remainingCalories: number;
    remainingProteinG: number;
    remainingCarbsG: number;
    remainingFatG: number;
    remainingSodiumMg: number;
  }
): Promise<AiMenuSniperResult> {
  const menuText = params.menuText.trim();
  if (!menuText && !params.photo) {
    throw new Error('请上传外卖/餐厅菜单截图，或输入店名与纠结的菜品名称');
  }

  const goalLabel = GOAL_LABELS[params.goalType];
  const budgetContext = `【用户当前目标与今日实时剩余预算】
- 健身目标：${goalLabel}
- 今日剩余热量预算：${Math.round(params.remainingCalories)} kcal
- 今日还差蛋白质：${Math.round(params.remainingProteinG * 10) / 10} g
- 今日还差碳水：${Math.round(params.remainingCarbsG * 10) / 10} g
- 今日还差脂肪：${Math.round(params.remainingFatG * 10) / 10} g
- 今日剩余钠额度：${Math.round(params.remainingSodiumMg)} mg`;

  const userPrompt = menuText
    ? `${budgetContext}\n\n【用户提供的菜单/外卖菜品清单】\n${menuText}\n\n请帮我狙击最优的 2~3 套点菜组合并标出避雷菜，返回 JSON。`
    : `${budgetContext}\n\n请识别照片/截图中的菜单，帮我狙击最优的 2~3 套点菜组合并标出避雷菜，返回 JSON。`;

  const raw = await callAiModel(ai, {
    systemPrompt: MENU_SNIPER_SYSTEM_PROMPT,
    messages: [{ role: 'user', text: userPrompt, photo: params.photo }],
    hasPhoto: Boolean(params.photo),
    temperature: 0.3
  });

  return parseAiMenuSniperResult(raw);
}

const CUSTOM_PREP_RECIPE_SYSTEM_PROMPT = `你是一位 IFBB Pro 备赛营养师兼中式减脂料理主厨。
请根据用户冰箱现有食材、期望场景以及今日剩余蛋白质/碳水/脂肪/钠缺口，设计一道「不干不柴、操作简单、严格贴合备赛生重与控油控钠」的单人份备赛食谱。

核心要求：
1. 食材重量以「生重/干重」和「精确克数调味料」为主，尽量贴合用户的单餐合理目标与今日剩余缺口（若剩余钠较低，务必用柠檬汁、黑胡椒、蒜末、醋等低钠方式提鲜）。
2. 提供 1 句核心防柴提香技巧（antiDryTip）和 3~4 步简洁可落地的烹饪步骤（steps）。
3. timingTag 仅允许取值之一：'regular' | 'pre_workout' | 'post_workout' | 'before_bed'。
4. items 数组中列出每种食材与调味料的精确克数（amountDesc）和营养明细（calories, proteinG, carbsG, fatG, fiberG, sodiumMg, potassiumMg），各项之和与顶层汇总基本一致。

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
  "fiberG": 4,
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
      "fiberG": 0,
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
  dailySummary?: DailyEnergySummary,
  athleteSnapshot?: string
): string {
  const sections: string[] = [
    `你是 CaliFit「热量账本」的超级私人健身与运动营养教练。请用专业、坦诚、有温度且结构清晰的中文回答用户问题，优先结合中式日常饮食、渐进超负荷与科学周期化（Periodization）给出可落地建议。

【专业教练决策准则】
1. 若用户表达「想减脂、想练出明显腹肌/马甲线」或咨询「增肌期/减脂期规划」：
   - 明确给出体脂生理线（男生体脂降到 ~10%~12% 腹肌块状清晰，女生 ~17%~19% 马甲线清晰），并依据用户当前体重/体脂，按保肌黄金速率（减脂 0.5%~0.8% 体重/周，干净增肌 0.2%~0.4% 体重/周）推算需要减/增多少公斤、建议周期周数（减脂通常 8~16 周，干净增肌 12~24 周），同时强调周期结束后安排 2~3 周「维持巩固期」防止反弹。
   - 给出精准的每日热量/三大营养素方案，以及可执行的渐进超负荷核心增厚动作（如悬垂举腿、绳索负重卷腹）和力量保肌提醒。
   - 务必在回复末尾同时附带 \`\`\`califit-phase 和 \`\`\`califit-goals 两个代码块，让用户一键开启多月周期并同步每日目标！
2. 若快照中有【教练长期记忆】（伤病禁忌、可用器械、饮食过敏/偏好），所有建议必须严格遵守，绝不推荐违背伤病或器械限制的动作与食物。
3. 回答饮食补缺口问题时，直接引用用户今日已吃内容与剩余蛋白质/热量/钠缺口，必要时附带 \`\`\`califit-meal 方便一键入账。`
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

  if (athleteSnapshot?.trim()) {
    sections.push(athleteSnapshot.trim());
  } else if (dailySummary) {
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
    `【可选的一键动作卡片输出协议】
仅当回复内容确实给出了对应可执行方案时，在回复**最末尾**附带相应代码块（纯合法 JSON，不要注释；普通闲聊不要强行输出）：
1. 制定/调整每日营养目标：
\`\`\`califit-goals
{"bmr":1700,"baseTdee":2350,"targetCalories":1850,"targetProteinG":145,"targetCarbsG":185,"targetFatG":55}
\`\`\`
2. 开启/调整多月健身周期计划（type 仅取 "cut" | "lean_bulk" | "maintain"）：
\`\`\`califit-phase
{"type":"cut","title":"12周腹肌刷脂期","durationWeeks":12,"startWeightKg":75,"targetWeightKg":70,"targetBodyFatPercent":12}
\`\`\`
3. 推荐了一顿具体可直接照吃的餐食（mealType 取 "breakfast"|"lunch"|"dinner"|"snack"）：
\`\`\`califit-meal
{"title":"晚间补蛋白：少油番茄滑牛肉配半碗米饭","portionNote":"150g生牛霖+150g番茄+100g米饭","mealType":"dinner","timingTag":"regular","calories":415,"proteinG":36,"carbsG":45,"fatG":9,"fiberG":2.5,"sodiumMg":480,"potassiumMg":780,"items":[{"name":"牛霖(生重)","amountDesc":"150g","calories":160,"proteinG":31.5,"carbsG":0,"fatG":3.2,"fiberG":0,"sodiumMg":85,"potassiumMg":520}]}
\`\`\`
4. 为用户编排了一套具体力量训练课表：
\`\`\`califit-template
{"name":"胸肩腹强化课表","splitTag":"AI定制","defaultDurationMinutes":55,"exercises":[{"name":"平板哑铃卧推","muscleGroup":"胸部","defaultSets":4,"defaultWeightKg":20,"defaultReps":10,"restSeconds":90},{"name":"悬垂举腿","muscleGroup":"核心","defaultSets":4,"defaultWeightKg":0,"defaultReps":12,"restSeconds":60}]}
\`\`\`
5. 建议用户今天切换碳循环模式（如高碳回填日/低碳日）：
\`\`\`califit-carb-day
{"carbDayType":"high"}
\`\`\``
  );

  return sections.join('\n\n');
}

export async function askNutritionCoach(
  ai: AiConfig,
  params: {
    profile?: UserProfile;
    dailySummary?: DailyEnergySummary;
    athleteSnapshot?: string;
    selectedDate?: string;
    history: ChatMessage[];
    userPrompt: string;
  }
): Promise<CoachReplyWithActions> {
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
    systemPrompt: buildCoachSystemPrompt(
      params.profile,
      params.dailySummary,
      params.athleteSnapshot
    ),
    messages: [...recentHistory, { role: 'user', text: prompt }],
    temperature: 0.6
  });

  return parseCoachReplyWithActions(raw, params.selectedDate);
}

export async function askNutritionCoachStream(
  ai: AiConfig,
  params: {
    profile?: UserProfile;
    dailySummary?: DailyEnergySummary;
    athleteSnapshot?: string;
    selectedDate?: string;
    history: ChatMessage[];
    userPrompt: string;
    onPreviewDelta?: (cleanPreviewText: string) => void;
  }
): Promise<CoachReplyWithActions> {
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

  const raw = await streamAiModel(
    ai,
    {
      systemPrompt: buildCoachSystemPrompt(
        params.profile,
        params.dailySummary,
        params.athleteSnapshot
      ),
      messages: [...recentHistory, { role: 'user', text: prompt }],
      temperature: 0.6
    },
    (accumulated) => {
      if (params.onPreviewDelta) {
        params.onPreviewDelta(stripCoachActionBlocksForStreamPreview(accumulated));
      }
    }
  );

  return parseCoachReplyWithActions(raw, params.selectedDate);
}

const PERIODIZED_SPLIT_SYSTEM_PROMPT = `你是一位拥有 NSCA-CSCS 与自然健美周期化编排经验的顶级力量训练教练。
请根据用户每周可训练天数、单次训练时长、重点强化方向、当前多月周期阶段、教练长期记忆（伤病禁忌与器械环境）、本周 6 大肌群组数短板以及历史动作力量基准，生成一套可直接存入训练模板库的多天周期分化课表。

核心编排准则：
1. 严格遵守伤病禁忌与可用器械限制（例如有肩伤避开颈后推举/过深臂屈伸；居家只有哑铃就绝不排龙门架/史密斯机动作）。
2. 容量与强度对齐周期阶段：减脂刷脂期保主项重量（6~10次/组）控总疲劳容量（单次约 14~20 组），并确保腹肌/核心渐进负重；干净增肌期把重点/弱项肌群安排在前半程并给出充沛刺激（周有效组数对齐 10~20 组黄金区间）。
3. 按用户历史力量基准合理配重 defaultWeightKg（历史有记录的动作直接参考其历史工作重量或微幅渐进；自重动作填 0；无记录动作按体重给出安全起步重量）。
4. 每个动作标注标准中文肌群（仅取：胸部 / 背部 / 腿臀 / 肩部 / 手臂 / 核心）及合理组间休息 restSeconds（大复合 120~180，中小肌群 60~90）。

输出格式要求：
只返回严格合法的 JSON 对象，结构如下：
{
  "programTitle": "周期分化课表总标题",
  "periodizationNote": "一句话说明本套课表如何匹配你的弱项、周期与伤病/器械约束",
  "days": [
    {
      "name": "Day 1 上肢推+核心强化",
      "splitTag": "AI四分化",
      "defaultDurationMinutes": 60,
      "focusNote": "上胸与中束优先，末尾安排渐进负重腹肌",
      "exercises": [
        {
          "name": "上斜哑铃卧推",
          "muscleGroup": "胸部",
          "defaultSets": 4,
          "defaultWeightKg": 24,
          "defaultReps": 10,
          "restSeconds": 120
        }
      ]
    }
  ]
}`;

export async function generatePeriodizedSplitWithAi(
  ai: AiConfig,
  params: {
    daysPerWeek: 2 | 3 | 4 | 5;
    focusGoal: string;
    sessionMinutes: number;
    profile: UserProfile;
    weeklyMuscleSummaryText: string;
    historicalStrengthText: string;
  }
): Promise<AiWorkoutSplitPlanResult> {
  const { profile } = params;
  const phaseLine = profile.activePhase
    ? `${profile.activePhase.title}（${profile.activePhase.type}，${profile.activePhase.durationWeeks}周）`
    : `未设长期周期，当前目标：${GOAL_LABELS[profile.goalType]}`;

  const mem = profile.coachMemory;
  const memLines = [
    `- 伤病禁忌：${mem?.injuries?.trim() || '无特殊伤病记录'}`,
    `- 可用器械：${mem?.equipment?.trim() || '常规商业健身房全套器械'}`
  ].join('\n');

  const userPrompt = `请为我生成一套 ${params.daysPerWeek} 天/周、单次约 ${params.sessionMinutes} 分钟的周期分化力量课表：
- 身体概况：${profile.gender === 'male' ? '男' : '女'}，${profile.age}岁，${profile.heightCm}cm，${profile.weightKg}kg
- 当前周期阶段：${phaseLine}
- 重点强化方向：${params.focusGoal.trim() || '自动补齐本周弱项肌群并均衡发展'}
${memLines}
- 本周 6 大肌群组数现状：${params.weeklyMuscleSummaryText}
- 历史代表动作力量基准：${params.historicalStrengthText}

请输出包含完整 ${params.daysPerWeek} 天的 JSON 课表。`;

  const raw = await callAiModel(ai, {
    systemPrompt: PERIODIZED_SPLIT_SYSTEM_PROMPT,
    messages: [{ role: 'user', text: userPrompt }],
    temperature: 0.45,
    timeoutMs: 75_000
  });

  return parseAiWorkoutSplitPlanResult(raw);
}

const PHYSIQUE_ASSESSOR_SYSTEM_PROMPT = `你是一位专业、客观且富有鼓励精神的自然健美裁判与运动康复体态评估师。
请结合用户提供的纯本地形体照片（单日多角度，或双日期 Before/After 同角度对比）以及客观软尺围度/美国海军体脂率/FFMI 数据，给出科学、友善、可执行的视觉体态诊断。

评估准则：
1. 绝不使用冒犯或焦虑制造语言；以自然健身审美与肌肉对称性为基准，客观分析皮下脂肪分布、腹肌/马甲线显露度（如上腹轮廓、腹白线、前锯肌、下腹脂肪厚度）、肩腰比（倒三角框架）与肌群平衡。
2. 必须将视觉观感与用户的美国海军体脂率/腰围数据交叉校准，给出合理的 estimatedBodyFatRange（例如“约 13%~15%，与软尺海军体脂基本吻合”）。
3. 如果是双日期 Before/After 对比模式，务必在 recompComparisonNote 中清晰指出前后在腰腹收紧度、肩背宽度、线条清晰度上的真实变化。
4. 在 nextActionPlan 中给出 2~3 条可直接落地的训练与饮食建议（如“继续维持每日 400kcal 缺口 4~6 周解锁清晰下腹”、“每周增加 4~6 组哑铃侧平举改善肩腰比”）。

输出格式要求：
只返回严格合法的 JSON 对象，结构如下：
{
  "estimatedBodyFatRange": "约 13%~15%（与软尺海军体脂 14.2% 吻合）",
  "abDefinitionStatus": "上腹四块轮廓初显，下腹仍有少量皮下脂肪覆盖，预计再减 2.5~3kg 纯脂可见清晰六块腹肌",
  "recompComparisonNote": "仅双日期对比时填写：前后对比腰腹线条明显收紧，肩部圆润度提升",
  "strengths": ["肩腰比框架良好", "手臂与背阔肌分离度不错"],
  "weakPoints": ["三角肌中束宽度可继续强化", "上胸锁骨部饱满度偏弱"],
  "nextActionPlan": [
    "继续执行当前 0.5%~0.7%/周 刷脂速率，保证蛋白质 ≥ 2.0g/kg 保肌",
    "每周安排 2 次渐进负重核心训练（悬垂举腿 + 绳索卷腹共 10~12 组）增强腹肌厚度"
  ]
}`;

export async function assessPhysiqueWithAi(
  ai: AiConfig,
  params: {
    mode: 'single' | 'compare';
    gender: UserProfile['gender'];
    heightCm: number;
    activePhaseTitle?: string;
    primaryDate: string;
    primaryMetricsText: string;
    compareDate?: string;
    compareMetricsText?: string;
    photos: CompressedMealPhoto[];
    photoLabels: string[];
  }
): Promise<AiPhysiqueAssessmentResult> {
  if (params.photos.length === 0) {
    throw new Error('请至少上传一张本地形体照后再发起视觉评估');
  }

  const genderLabel = params.gender === 'male' ? '男' : '女';
  const phaseText = params.activePhaseTitle ? `当前周期：${params.activePhaseTitle}` : '无特定周期';
  const labelsDesc = params.photoLabels.map((lbl, i) => `图${i + 1}: ${lbl}`).join('；');

  const userPrompt =
    params.mode === 'compare' && params.compareDate
      ? `请进行双日期 Before vs After 形体蜕变视觉评估：
- 用户档案：${genderLabel}，身高 ${params.heightCm}cm，${phaseText}
- 照片顺序：${labelsDesc}
- 起点 (${params.primaryDate}) 围度数据：${params.primaryMetricsText}
- 终点 (${params.compareDate}) 围度数据：${params.compareMetricsText || '暂无围度记录'}

请重点对比前后变化并输出 JSON 评估报告。`
      : `请进行单日体态、体脂视觉校准与肌群对称性评估：
- 用户档案：${genderLabel}，身高 ${params.heightCm}cm，${phaseText}
- 照片角度：${labelsDesc}
- 当日 (${params.primaryDate}) 围度数据：${params.primaryMetricsText}

请综合照片与围度数据输出 JSON 评估报告。`;

  const raw = await callAiModel(ai, {
    systemPrompt: PHYSIQUE_ASSESSOR_SYSTEM_PROMPT,
    messages: [{ role: 'user', text: userPrompt, photos: params.photos }],
    hasPhoto: true,
    temperature: 0.35,
    timeoutMs: 75_000
  });

  return parseAiPhysiqueAssessmentResult(raw);
}

const UNIVERSAL_QUICK_LOG_SYSTEM_PROMPT = `你是 CaliFit「热量账本」的万能一句话多维打卡解析引擎。
用户会用一句自然的中文同时描述今天的饮食、力量或有氧运动、饮水量、体重中的任意一项或多项。请你精准拆解为结构化 JSON，方便用户一键全部写入账本。

精准拆解规则：
1. 饮食 meals（数组，没提到则 []）：
   - 按句子里提到的餐次（早/午/晚/加餐）确定 mealType（'breakfast' | 'lunch' | 'dinner' | 'snack'），未提则按当前时间 currentHour 合理推断。
   - 严格区分生重/熟重并计入常见中式烹调用油与钠/钾含量（1g盐 ≈ 393mg钠），在 items 列出拆解明细。
2. 运动 workouts（数组，没提到则 []）：
   - 力量训练 category 为 'strength'，把“80kg 4x8”展开为 4 个 sets 对象，标明中文 muscleGroup 和合理 durationMinutes、metValue（约 4.5~6.0）。
   - 有氧训练 category 为 'cardio'，exercises 为 []，标明合理 durationMinutes 与 metValue（跑步机爬坡约 6.0，慢跑约 8.0，快走约 4.3）。
3. 饮水 waterDeltaMl（正整数毫升，没提到填 0；“1瓶水/两杯水”按 500ml 估算）。
4. 体重 weightKg（公斤数字，没提到则省略该字段；若用户说“148斤”务必除以 2 换算为 74 kg！）。

输出格式要求：
只返回严格合法的 JSON 对象，结构如下：
{
  "summaryNote": "识别到1顿午餐、1次力量训练、500ml饮水与体重73.6kg",
  "meals": [
    {
      "mealType": "lunch",
      "timingTag": "regular",
      "title": "少油青椒鸡胸配米饭",
      "portionNote": "180g生鸡胸+150g熟米饭+5g油",
      "calories": 430,
      "proteinG": 45.2,
      "carbsG": 46.5,
      "fatG": 7.8,
      "fiberG": 2.4,
      "sodiumMg": 480,
      "potassiumMg": 760,
      "items": []
    }
  ],
  "workouts": [
    {
      "category": "strength",
      "title": "平板卧推力量训练",
      "durationMinutes": 35,
      "metValue": 4.8,
      "exercises": [
        {
          "name": "平板杠铃卧推",
          "muscleGroup": "胸部",
          "sets": [
            { "weightKg": 80, "reps": 8 },
            { "weightKg": 80, "reps": 8 }
          ]
        }
      ]
    }
  ],
  "waterDeltaMl": 500,
  "weightKg": 73.6
}`;

export async function parseUniversalQuickLogWithAi(
  ai: AiConfig,
  params: {
    text: string;
    currentHour: number;
    weightKg: number;
  }
): Promise<AiQuickLogBundle> {
  const input = params.text.trim();
  if (!input) {
    throw new Error('请输入一句话打卡内容，如“午饭吃了180g鸡胸和一碗米饭，喝水500ml”');
  }

  const userPrompt = `当前本地时间：${params.currentHour}:00｜用户参考体重：${params.weightKg}kg
用户一句话打卡：${input}

请解析出所有饮食、运动、饮水与体重记录并返回 JSON。`;

  const raw = await callAiModel(ai, {
    systemPrompt: UNIVERSAL_QUICK_LOG_SYSTEM_PROMPT,
    messages: [{ role: 'user', text: userPrompt }],
    temperature: 0.2
  });

  return parseAiQuickLogBundle(raw);
}

export async function generateDailyBriefingStream(
  ai: AiConfig,
  params: {
    mode: 'pre_workout' | 'evening_wrap';
    currentHour: number;
    athleteSnapshot: string;
    onPreviewDelta?: (text: string) => void;
  }
): Promise<string> {
  const isPreWorkout = params.mode === 'pre_workout';
  const systemPrompt = isPreWorkout
    ? `你是 CaliFit「热量账本」的赛前/练前战备官。请根据用户的实时运动员状态快照和当前时间，输出一份极度精炼、可直接执行的「⚡ 练前战备简报」（160~260字，分 3~4 条要点）：
1. 练前充能与泵感配给：结合今日已吃碳水/钠/水，给出练前 45~60 分钟具体该补什么快碳、是否需补 0.5~1g 食盐（200~400mg 钠）与 400ml 水。
2. 咖啡因与恢复决策：严格对照当前时间（${params.currentHour}:00）与 16:00 睡眠红线（若已超过 16:00 提醒停用咖啡因以免影响深睡；若睡眠 <6.5h 或体感疲劳，建议今天切换主动减载 Deload）。
3. 今日训练优先级：直接点名本周组数滞后的 1~2 个肌群与核心动作目标重量（严格避开长期记忆里的伤病禁忌）。
不要输出任何 JSON 代码块。`
    : `你是 CaliFit「热量账本」的晚间营养收口官。请根据用户的实时运动员状态快照和当前时间，输出一份极度精炼、可直接执行的「🌙 晚间营养收口简报」（160~260字，分 3~4 条要点）：
1. 今日账本审计：一句话点出剩余热量、蛋白质缺口、4 餐亮氨酸合成脉冲触发数、膳食纤维与钠钾平衡状况。
2. 晚间精准收口食谱：给出 1~2 个具体中式家常/便利店食物搭配及精确克数，完美填平蛋白/钾缺口且不超热量与钠上限（严格遵守长期记忆忌口）。
3. 夜间恢复与明日节奏：结合当前周期进度与今日消耗，给出一句高质量睡眠/明日补水提醒。
不要输出任何 JSON 代码块。`;

  const userPrompt = `当前本地时间：${params.currentHour}:00\n\n${params.athleteSnapshot}\n\n请立即生成简报。`;

  return streamAiModel(
    ai,
    {
      systemPrompt,
      messages: [{ role: 'user', text: userPrompt }],
      temperature: 0.5
    },
    (accumulated) => {
      params.onPreviewDelta?.(accumulated);
    }
  );
}
