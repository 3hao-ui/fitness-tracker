import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Bot,
  Brain,
  CalendarRange,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Dumbbell,
  Flame,
  KeyRound,
  RefreshCw,
  Send,
  Settings,
  ShieldCheck,
  Sparkles,
  Target,
  Trash2,
  User as UserIcon,
  Utensils
} from 'lucide-react';
import { askNutritionCoachStream } from '../../ai/aiClient';
import { compileAthleteStateSnapshot } from '../../ai/coachContext';
import {
  bodyMeasurementRepo,
  chatRepo,
  dailyStatusRepo,
  mealRepo,
  profileRepo,
  weightRepo,
  workoutRepo,
  workoutTemplateRepo
} from '../../db/database';
import { DEFAULT_TARGET_WATER_ML } from '../../domain/carbCycle';
import {
  DEFAULT_TARGET_POTASSIUM_MG,
  DEFAULT_TARGET_SODIUM_MG,
  summarizeDailyEnergy
} from '../../domain/energy';
import { PHASE_TYPE_META } from '../../domain/periodization';
import { hasValidAiKey, useSettingsStore } from '../../settings/settingsStore';
import type {
  CarbDayType,
  CoachSuggestedMeal,
  CoachSuggestedTemplate,
  FitnessPhasePlan,
  RecommendedGoals,
  UserProfile
} from '../../types/models';
import { formatDisplayDate, getTodayDateStr, shiftDateStr } from '../../utils/date';
import { SettingsPanel } from './SettingsPanel';

export interface CoachAndSettingsPageProps {
  selectedDate: string;
  profile: UserProfile;
  initialSubTab?: 'chat' | 'settings';
  subTabRequestKey?: number;
}

const QUICK_PROMPTS = [
  '🔥 我想减脂练出明显腹肌，帮我规划周期和每天吃多少',
  '💪 帮我规划 16 周干净增肌周期与每日营养目标',
  '🍽️ 结合我今天已吃的食物，晚饭吃什么能补齐蛋白质且不超热量？',
  '🏋️ 结合我本周各肌群组数短板，帮我排一套今天的训练课表'
] as const;

const CARB_DAY_NAMES: Record<CarbDayType, string> = {
  standard: '标准日',
  high: '🔥 高碳回填日',
  medium: '⚡ 中碳训练日',
  low: '💧 低碳刷脂日'
};

export function CoachAndSettingsPage({
  selectedDate,
  profile,
  initialSubTab = 'chat',
  subTabRequestKey = 0
}: CoachAndSettingsPageProps) {
  const [subTab, setSubTab] = useState<'chat' | 'settings'>(initialSubTab);
  const [inputText, setInputText] = useState('');
  const [sending, setSending] = useState(false);
  const [streamingPreviewText, setStreamingPreviewText] = useState('');
  const [chatError, setChatError] = useState<string | null>(null);
  const [appliedActionKeys, setAppliedActionKeys] = useState<Record<string, boolean>>({});
  const [applyingActionKey, setApplyingActionKey] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  // Durable coach memory drawer state (100% offline capable!)
  const [memoryOpen, setMemoryOpen] = useState(false);
  const [memInjuries, setMemInjuries] = useState(profile.coachMemory?.injuries ?? '');
  const [memEquipment, setMemEquipment] = useState(profile.coachMemory?.equipment ?? '');
  const [memDiet, setMemDiet] = useState(profile.coachMemory?.dietPreferences ?? '');
  const [savingMemory, setSavingMemory] = useState(false);
  const [memorySavedNotice, setMemorySavedNotice] = useState(false);

  const settings = useSettingsStore((state) => state.settings);
  const aiReady = hasValidAiKey(settings.ai);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab, subTabRequestKey]);

  useEffect(() => {
    setMemInjuries(profile.coachMemory?.injuries ?? '');
    setMemEquipment(profile.coachMemory?.equipment ?? '');
    setMemDiet(profile.coachMemory?.dietPreferences ?? '');
  }, [profile.coachMemory]);

  useEffect(() => {
    if (!memorySavedNotice) return undefined;
    const timer = window.setTimeout(() => setMemorySavedNotice(false), 2200);
    return () => window.clearTimeout(timer);
  }, [memorySavedNotice]);

  // Live athlete telemetry queries for Full Athlete State Snapshot
  const start14d = shiftDateStr(selectedDate, -13);
  const dailyMeals =
    useLiveQuery(() => mealRepo.listByDate(selectedDate), [selectedDate]) ?? [];
  const dailyWorkouts =
    useLiveQuery(() => workoutRepo.listByDate(selectedDate), [selectedDate]) ?? [];
  const dailyStatus = useLiveQuery(() => dailyStatusRepo.getByDate(selectedDate), [selectedDate]);
  const recentWeights = useLiveQuery(() => weightRepo.listRecent(30), []) ?? [];
  const recentMeals14d =
    useLiveQuery(() => mealRepo.listRange(start14d, selectedDate), [start14d, selectedDate]) ?? [];
  const allWorkouts = useLiveQuery(() => workoutRepo.listAllActive(), []) ?? [];
  const measurements = useLiveQuery(() => bodyMeasurementRepo.listAllActive(), []) ?? [];
  const messages = useLiveQuery(() => chatRepo.listAll(), []) ?? [];

  const latestMeasurement =
    measurements.length > 0 ? measurements[measurements.length - 1] : undefined;

  const carbCycleEnabled = Boolean(profile.enableCarbCycle);
  const effectiveCarbDayType: CarbDayType = carbCycleEnabled
    ? (dailyStatus?.carbDayType ?? 'standard')
    : 'standard';

  const summary = useMemo(
    () => summarizeDailyEnergy(profile, dailyMeals, dailyWorkouts, effectiveCarbDayType),
    [profile, dailyMeals, dailyWorkouts, effectiveCarbDayType]
  );

  const athleteSnapshot = useMemo(
    () =>
      compileAthleteStateSnapshot({
        selectedDate,
        profile,
        dailySummary: summary,
        dailyMeals,
        dailyWorkouts,
        dailyStatus,
        recentWeights,
        recentMeals14d,
        allWorkouts,
        latestMeasurement
      }),
    [
      selectedDate,
      profile,
      summary,
      dailyMeals,
      dailyWorkouts,
      dailyStatus,
      recentWeights,
      recentMeals14d,
      allWorkouts,
      latestMeasurement
    ]
  );

  useEffect(() => {
    if (subTab === 'chat') {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages.length, sending, streamingPreviewText, subTab]);

  const handleSaveMemory = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (savingMemory) return;
    try {
      setSavingMemory(true);
      await profileRepo.patch({
        coachMemory: {
          injuries: memInjuries.trim() || undefined,
          equipment: memEquipment.trim() || undefined,
          dietPreferences: memDiet.trim() || undefined
        }
      });
      setMemorySavedNotice(true);
      setMemoryOpen(false);
    } finally {
      setSavingMemory(false);
    }
  };

  const handleSendMessage = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || sending || !aiReady) return;

    setChatError(null);
    setInputText('');
    setStreamingPreviewText('');

    try {
      setSending(true);
      const priorHistory = messages;
      await chatRepo.add({
        role: 'user',
        content: trimmed
      });

      const reply = await askNutritionCoachStream(settings.ai, {
        profile,
        dailySummary: summary,
        athleteSnapshot,
        selectedDate,
        history: priorHistory,
        userPrompt: trimmed,
        onPreviewDelta: (cleanPreview) => {
          setStreamingPreviewText(cleanPreview);
        }
      });

      await chatRepo.add({
        role: 'assistant',
        content: reply.cleanText,
        suggestedGoals: reply.suggestedGoals,
        suggestedPhase: reply.suggestedPhase,
        suggestedMeal: reply.suggestedMeal,
        suggestedTemplate: reply.suggestedTemplate,
        suggestedCarbDay: reply.suggestedCarbDay
      });
    } catch (error) {
      setChatError(
        error instanceof Error ? error.message : '请求 AI 营养教练失败，请稍后重试'
      );
    } finally {
      setSending(false);
      setStreamingPreviewText('');
    }
  };

  const handleSubmitForm = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void handleSendMessage(inputText);
  };

  const handleApplySuggestedGoals = async (messageId: string, goals: RecommendedGoals) => {
    const actionKey = `${messageId}:goals`;
    try {
      setApplyingActionKey(actionKey);
      setChatError(null);
      await profileRepo.patch({
        targetCalories: Math.round(goals.targetCalories),
        targetProteinG: Math.round(goals.targetProteinG),
        targetCarbsG: Math.round(goals.targetCarbsG),
        targetFatG: Math.round(goals.targetFatG),
        targetSodiumMg: goals.targetSodiumMg ?? profile.targetSodiumMg ?? DEFAULT_TARGET_SODIUM_MG,
        targetPotassiumMg:
          goals.targetPotassiumMg ?? profile.targetPotassiumMg ?? DEFAULT_TARGET_POTASSIUM_MG,
        targetWaterMl: goals.targetWaterMl ?? profile.targetWaterMl ?? DEFAULT_TARGET_WATER_ML
      });
      setAppliedActionKeys((prev) => ({ ...prev, [actionKey]: true }));
    } catch (error) {
      setChatError(error instanceof Error ? error.message : '应用目标失败，请重试');
    } finally {
      setApplyingActionKey(null);
    }
  };

  const handleApplySuggestedPhase = async (
    messageId: string,
    phase: FitnessPhasePlan,
    pairedGoals?: RecommendedGoals
  ) => {
    const actionKey = `${messageId}:phase`;
    try {
      setApplyingActionKey(actionKey);
      setChatError(null);
      const mappedGoalType = PHASE_TYPE_META[phase.type].mappedGoalType;
      await profileRepo.patch({
        activePhase: phase,
        goalType: mappedGoalType,
        ...(pairedGoals
          ? {
              targetCalories: Math.round(pairedGoals.targetCalories),
              targetProteinG: Math.round(pairedGoals.targetProteinG),
              targetCarbsG: Math.round(pairedGoals.targetCarbsG),
              targetFatG: Math.round(pairedGoals.targetFatG)
            }
          : {})
      });
      setAppliedActionKeys((prev) => ({
        ...prev,
        [actionKey]: true,
        ...(pairedGoals ? { [`${messageId}:goals`]: true } : {})
      }));
    } catch (error) {
      setChatError(error instanceof Error ? error.message : '开启周期计划失败，请重试');
    } finally {
      setApplyingActionKey(null);
    }
  };

  const handleApplySuggestedMeal = async (messageId: string, meal: CoachSuggestedMeal) => {
    const actionKey = `${messageId}:meal`;
    try {
      setApplyingActionKey(actionKey);
      setChatError(null);
      await mealRepo.add({
        date: selectedDate,
        mealType: meal.mealType ?? 'dinner',
        timingTag: meal.timingTag ?? 'regular',
        title: meal.title,
        portionNote: meal.portionNote || '1份',
        calories: Math.round(meal.calories),
        proteinG: Math.round(meal.proteinG * 10) / 10,
        carbsG: Math.round(meal.carbsG * 10) / 10,
        fatG: Math.round(meal.fatG * 10) / 10,
        fiberG: Math.round((meal.fiberG ?? 0) * 10) / 10,
        sodiumMg: Math.round(meal.sodiumMg ?? 0),
        potassiumMg: Math.round(meal.potassiumMg ?? 0),
        items: meal.items ?? [],
        source: 'ai'
      });
      setAppliedActionKeys((prev) => ({ ...prev, [actionKey]: true }));
    } catch (error) {
      setChatError(error instanceof Error ? error.message : '记入推荐餐食失败，请重试');
    } finally {
      setApplyingActionKey(null);
    }
  };

  const handleApplySuggestedTemplate = async (
    messageId: string,
    template: CoachSuggestedTemplate
  ) => {
    const actionKey = `${messageId}:template`;
    try {
      setApplyingActionKey(actionKey);
      setChatError(null);
      await workoutTemplateRepo.add({
        name: template.name,
        splitTag: template.splitTag || 'AI定制',
        defaultDurationMinutes: template.defaultDurationMinutes || 50,
        exercises: template.exercises
      });
      setAppliedActionKeys((prev) => ({ ...prev, [actionKey]: true }));
    } catch (error) {
      setChatError(error instanceof Error ? error.message : '保存训练课表模板失败，请重试');
    } finally {
      setApplyingActionKey(null);
    }
  };

  const handleApplySuggestedCarbDay = async (messageId: string, carbDay: CarbDayType) => {
    const actionKey = `${messageId}:carb`;
    try {
      setApplyingActionKey(actionKey);
      setChatError(null);
      if (!profile.enableCarbCycle && carbDay !== 'standard') {
        await profileRepo.patch({ enableCarbCycle: true });
      }
      await dailyStatusRepo.setCarbDayType(selectedDate, carbDay);
      setAppliedActionKeys((prev) => ({ ...prev, [actionKey]: true }));
    } catch (error) {
      setChatError(error instanceof Error ? error.message : '切换碳循环日失败，请重试');
    } finally {
      setApplyingActionKey(null);
    }
  };

  const handleClearChat = async () => {
    if (sending || messages.length === 0) return;
    await chatRepo.clear();
    setAppliedActionKeys({});
    setChatError(null);
  };

  const isToday = selectedDate === getTodayDateStr();
  const hasAnyMemory = Boolean(
    profile.coachMemory?.injuries ||
      profile.coachMemory?.equipment ||
      profile.coachMemory?.dietPreferences
  );

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Top Header & Segmented Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            {subTab === 'chat' ? 'AI 超级私人教练 2.0' : '档案与系统设置'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            {subTab === 'chat'
              ? '全状态感知（周期/趋势代谢/体脂/本周肌群组数/长期记忆）· 流式输出 · 一键写入账本'
              : '管理个人身体目标、本地 AI 密钥、小圈子配置码、数据备份与云同步'}
          </p>
        </div>

        <div
          role="tablist"
          aria-label="AI 教练与设置切换"
          className="inline-grid grid-cols-2 rounded-2xl bg-slate-200/75 p-1 self-start sm:self-auto w-full sm:w-auto shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'chat'}
            onClick={() => setSubTab('chat')}
            className={`inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold transition cursor-pointer ${
              subTab === 'chat'
                ? 'bg-white text-emerald-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Sparkles className="h-4 w-4 shrink-0" />
            <span>AI 营养教练</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'settings'}
            onClick={() => setSubTab('settings')}
            className={`inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold transition cursor-pointer ${
              subTab === 'settings'
                ? 'bg-white text-emerald-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Settings className="h-4 w-4 shrink-0" />
            <span>档案与系统设置</span>
          </button>
        </div>
      </div>

      {/* Sub-tab 1: AI Nutrition Coach 2.0 */}
      {subTab === 'chat' && (
        <div className="space-y-3.5">
          {/* Live Context Banner */}
          <div className="rounded-2xl border border-emerald-200/80 bg-gradient-to-r from-emerald-50 via-teal-50/70 to-white px-4 py-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm font-medium text-emerald-900">
              <Flame className="h-4 w-4 text-emerald-600 shrink-0" />
              {profile.activePhase && (
                <span className="rounded-full bg-white/95 border border-emerald-200/90 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                  {PHASE_TYPE_META[profile.activePhase.type].shortBadge} · {profile.activePhase.title}
                </span>
              )}
              {carbCycleEnabled && effectiveCarbDayType !== 'standard' && (
                <span className="rounded-full bg-white/90 border border-emerald-200/80 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                  {summary.effectiveTargets.shortLabel}
                </span>
              )}
              <span className="tabular-nums">
                {isToday ? '今日' : `${formatDisplayDate(selectedDate)} `}已摄入{' '}
                <strong>{summary.intakeCalories}</strong> kcal · 剩余{' '}
                <strong>{summary.remainingCalories}</strong> kcal · 蛋白{' '}
                <strong>
                  {summary.proteinG}/{summary.effectiveTargets.targetProteinG}g
                </strong>
              </span>
            </div>
            <span className="text-[11px] font-medium text-emerald-700/90">
              已自动挂载全维度运动员状态快照
            </span>
          </div>

          {/* Durable Coach Memory Drawer (Works 100% Offline!) */}
          <div className="rounded-2xl bg-white border border-slate-200/80 shadow-sm overflow-hidden">
            <button
              type="button"
              onClick={() => setMemoryOpen((prev) => !prev)}
              aria-expanded={memoryOpen}
              className="w-full px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-left hover:bg-slate-50/70 transition cursor-pointer"
            >
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-violet-50 text-violet-600 shrink-0">
                  <Brain className="h-4 w-4" />
                </div>
                <span className="text-xs sm:text-sm font-semibold text-slate-900">
                  教练长期记忆（伤病 / 器械 / 饮食忌口）
                </span>
                {memorySavedNotice && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                    <Check className="h-3 w-3" />
                    已永久记住
                  </span>
                )}
                {!memoryOpen && hasAnyMemory && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {profile.coachMemory?.injuries && (
                      <span className="rounded-full bg-rose-50 border border-rose-200/70 px-2 py-0.5 text-[11px] font-medium text-rose-700">
                        🩹 {profile.coachMemory.injuries}
                      </span>
                    )}
                    {profile.coachMemory?.equipment && (
                      <span className="rounded-full bg-sky-50 border border-sky-200/70 px-2 py-0.5 text-[11px] font-medium text-sky-700">
                        🏋️ {profile.coachMemory.equipment}
                      </span>
                    )}
                    {profile.coachMemory?.dietPreferences && (
                      <span className="rounded-full bg-amber-50 border border-amber-200/70 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                        🍽️ {profile.coachMemory.dietPreferences}
                      </span>
                    )}
                  </div>
                )}
                {!memoryOpen && !hasAnyMemory && (
                  <span className="text-[11px] text-slate-400">
                    点击设定，教练每次回答都会严格避开你的伤病和忌口
                  </span>
                )}
              </div>

              <span className="inline-flex items-center gap-1 text-xs font-medium text-violet-700 shrink-0">
                <span>{memoryOpen ? '收起' : hasAnyMemory ? '编辑记忆' : '去设置'}</span>
                {memoryOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </span>
            </button>

            {memoryOpen && (
              <form
                onSubmit={handleSaveMemory}
                className="border-t border-slate-100 px-4 py-3.5 bg-slate-50/50 space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="space-y-1">
                    <label htmlFor="coach-mem-injuries" className="block text-xs font-medium text-slate-600">
                      🩹 伤病与动作禁忌
                    </label>
                    <input
                      id="coach-mem-injuries"
                      type="text"
                      value={memInjuries}
                      onChange={(e) => setMemInjuries(e.target.value)}
                      placeholder="如：左肩前束弹响、腰椎忌大重量硬拉"
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/20"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="coach-mem-equipment" className="block text-xs font-medium text-slate-600">
                      🏋️ 可用训练器械环境
                    </label>
                    <input
                      id="coach-mem-equipment"
                      type="text"
                      value={memEquipment}
                      onChange={(e) => setMemEquipment(e.target.value)}
                      placeholder="如：商业健身房 / 居家哑铃+引体杆"
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/20"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="coach-mem-diet" className="block text-xs font-medium text-slate-600">
                      🍽️ 饮食偏好与过敏忌口
                    </label>
                    <input
                      id="coach-mem-diet"
                      type="text"
                      value={memDiet}
                      onChange={(e) => setMemDiet(e.target.value)}
                      placeholder="如：乳糖不耐受、不吃海鲜、喜欢牛肉土豆"
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/20"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setMemoryOpen(false)}
                    className="rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3.5 py-1.5 text-xs font-semibold text-slate-600 transition cursor-pointer"
                  >
                    取消
                  </button>
                  <button
                    type="submit"
                    disabled={savingMemory}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 hover:bg-violet-700 disabled:opacity-60 px-4 py-1.5 text-xs font-semibold text-white shadow-xs transition cursor-pointer"
                  >
                    <Check className="h-3.5 w-3.5" />
                    {savingMemory ? '保存中...' : '保存长期记忆'}
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Empty State when AI Key is not configured */}
          {!aiReady && (
            <div className="rounded-2xl bg-white border border-slate-200/80 shadow-sm p-6 sm:p-8 text-center space-y-4">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
                <ShieldCheck className="h-6 w-6" />
              </div>
              <div className="space-y-1.5 max-w-lg mx-auto">
                <h2 className="text-base sm:text-lg font-bold text-slate-900">
                  无需 API Key，核心记录与多月周期管理已 100% 离线可用
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
                  你现在依然可以使用看板上的多月「腹肌刷脂 / 增肌周期管家」、214 种中式生重食物库、智能备赛菜与训练记录。配置自己的 API Key 后，即可解锁流式 AI 教练对话、一键生成周期/餐食/课表、拍营养表查刺客与外卖点菜狙击手。
                </p>
              </div>
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setSubTab('settings')}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white shadow-sm shadow-emerald-600/20 transition cursor-pointer"
                >
                  <KeyRound className="h-4 w-4" />
                  <span>前往配置 AI API Key / 导入好友配置码</span>
                </button>
              </div>
            </div>
          )}

          {/* Quick Prompt Pills */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-500">快捷提问（支持一键应用结果）</span>
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => void handleClearChat()}
                  disabled={sending}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-slate-500 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50 transition cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>清空对话</span>
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {QUICK_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={!aiReady || sending}
                  onClick={() => void handleSendMessage(prompt)}
                  className="rounded-full border border-slate-200 bg-white hover:border-emerald-300 hover:bg-emerald-50/70 disabled:opacity-50 disabled:cursor-not-allowed px-3.5 py-1.5 text-xs font-medium text-slate-700 transition cursor-pointer text-left"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>

          {/* Chat Container */}
          <div className="rounded-2xl bg-white border border-slate-200/80 shadow-sm overflow-hidden flex flex-col">
            {/* Message List */}
            <div className="p-4 sm:p-5 space-y-4 min-h-[280px] max-h-[54vh] overflow-y-auto bg-slate-50/40">
              {messages.length === 0 && !sending ? (
                <div className="h-full min-h-[220px] flex flex-col items-center justify-center text-center text-slate-400 space-y-2 px-4">
                  <Bot className="h-9 w-9 text-emerald-500/70" />
                  <p className="text-sm font-medium text-slate-600">
                    {aiReady
                      ? '试试点击「我想减脂练出明显腹肌」，体验全维度周期规划与一键应用'
                      : '配置好 AI 密钥后，即可在这里与超级私人营养教练流式对话'}
                  </p>
                  <p className="text-xs text-slate-400 max-w-md">
                    教练已实时读取你的周期进度、平滑趋势代谢、美国海军体脂、本周 6 大肌群组数、今日已吃餐食与长期伤病记忆。
                  </p>
                </div>
              ) : (
                messages.map((msg) => {
                  const isUser = msg.role === 'user';
                  const goalsApplied = Boolean(appliedActionKeys[`${msg.id}:goals`]);
                  const goalsApplying = applyingActionKey === `${msg.id}:goals`;
                  const phaseApplied = Boolean(appliedActionKeys[`${msg.id}:phase`]);
                  const phaseApplying = applyingActionKey === `${msg.id}:phase`;
                  const mealApplied = Boolean(appliedActionKeys[`${msg.id}:meal`]);
                  const mealApplying = applyingActionKey === `${msg.id}:meal`;
                  const tplApplied = Boolean(appliedActionKeys[`${msg.id}:template`]);
                  const tplApplying = applyingActionKey === `${msg.id}:template`;
                  const carbApplied = Boolean(appliedActionKeys[`${msg.id}:carb`]);
                  const carbApplying = applyingActionKey === `${msg.id}:carb`;

                  return (
                    <div
                      key={msg.id}
                      className={`flex items-start gap-2.5 ${isUser ? 'flex-row-reverse' : 'flex-row'}`}
                    >
                      <div
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                          isUser
                            ? 'bg-emerald-600 text-white'
                            : 'bg-white border border-slate-200 text-emerald-600 shadow-xs'
                        }`}
                      >
                        {isUser ? <UserIcon className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
                      </div>

                      <div className={`max-w-[86%] sm:max-w-[78%] space-y-2.5 ${isUser ? 'items-end' : 'items-start'}`}>
                        <div
                          className={`rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap break-words ${
                            isUser
                              ? 'bg-emerald-600 text-white rounded-tr-sm'
                              : 'bg-white border border-slate-200/80 text-slate-800 rounded-tl-sm shadow-xs'
                          }`}
                        >
                          {msg.content}
                        </div>

                        {/* Action Card 1: Suggested Multi-Month Phase Plan */}
                        {!isUser && msg.suggestedPhase && (
                          <div className="rounded-2xl border border-rose-200 bg-rose-50/75 p-3.5 sm:p-4 space-y-3 shadow-xs">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 text-xs font-bold text-rose-900">
                                <CalendarRange className="h-4 w-4 text-rose-600" />
                                <span>教练定制周期计划 · {msg.suggestedPhase.title}</span>
                              </div>
                              <span className="rounded-full bg-white/90 border border-rose-200 px-2 py-0.5 text-[11px] font-semibold text-rose-700 tabular-nums">
                                {PHASE_TYPE_META[msg.suggestedPhase.type].shortBadge} ·{' '}
                                {msg.suggestedPhase.durationWeeks} 周
                              </span>
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-center">
                              <div className="rounded-xl bg-white/90 border border-rose-200/60 px-2.5 py-2">
                                <div className="text-[11px] text-slate-500">起始 → 目标体重</div>
                                <div className="text-xs sm:text-sm font-bold text-slate-900 tabular-nums">
                                  {msg.suggestedPhase.startWeightKg} → {msg.suggestedPhase.targetWeightKg} kg
                                </div>
                              </div>
                              <div className="rounded-xl bg-white/90 border border-rose-200/60 px-2.5 py-2">
                                <div className="text-[11px] text-slate-500">计划周期</div>
                                <div className="text-xs sm:text-sm font-bold text-rose-700 tabular-nums">
                                  {msg.suggestedPhase.durationWeeks} 周
                                </div>
                              </div>
                              {msg.suggestedPhase.targetBodyFatPercent !== undefined && (
                                <div className="rounded-xl bg-white/90 border border-rose-200/60 px-2.5 py-2 col-span-2 sm:col-span-1">
                                  <div className="text-[11px] text-slate-500">目标体脂线</div>
                                  <div className="text-xs sm:text-sm font-bold text-emerald-700 tabular-nums">
                                    {msg.suggestedPhase.targetBodyFatPercent}%
                                  </div>
                                </div>
                              )}
                            </div>

                            <button
                              type="button"
                              disabled={phaseApplied || phaseApplying}
                              onClick={() =>
                                void handleApplySuggestedPhase(
                                  msg.id,
                                  msg.suggestedPhase!,
                                  msg.suggestedGoals
                                )
                              }
                              className={`w-full inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
                                phaseApplied
                                  ? 'bg-emerald-100 text-emerald-800 cursor-default'
                                  : 'bg-rose-600 hover:bg-rose-700 text-white shadow-xs'
                              }`}
                            >
                              <CheckCircle2 className="h-4 w-4" />
                              <span>
                                {phaseApplied
                                  ? '已开启此周期计划（可在今日看板查看进度）'
                                  : phaseApplying
                                    ? '正在开启周期...'
                                    : msg.suggestedGoals
                                      ? '一键开启此周期计划并同步每日目标'
                                      : '一键开启此周期计划'}
                              </span>
                            </button>
                          </div>
                        )}

                        {/* Action Card 2: Suggested Daily Nutrition Goals */}
                        {!isUser && msg.suggestedGoals && (
                          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 p-3.5 sm:p-4 space-y-3 shadow-xs">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-900">
                                <Target className="h-4 w-4 text-emerald-600" />
                                <span>教练推荐的每日营养目标</span>
                              </div>
                              <span className="text-[11px] text-emerald-700 tabular-nums">
                                BMR {msg.suggestedGoals.bmr} · TDEE {msg.suggestedGoals.baseTdee}
                              </span>
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                              <div className="rounded-xl bg-white/90 border border-emerald-200/70 px-2.5 py-2 text-center">
                                <div className="text-[11px] text-slate-500">每日热量</div>
                                <div className="text-sm font-bold text-emerald-700 tabular-nums">
                                  {msg.suggestedGoals.targetCalories} kcal
                                </div>
                              </div>
                              <div className="rounded-xl bg-white/90 border border-emerald-200/70 px-2.5 py-2 text-center">
                                <div className="text-[11px] text-slate-500">蛋白质</div>
                                <div className="text-sm font-bold text-slate-900 tabular-nums">
                                  {msg.suggestedGoals.targetProteinG} g
                                </div>
                              </div>
                              <div className="rounded-xl bg-white/90 border border-emerald-200/70 px-2.5 py-2 text-center">
                                <div className="text-[11px] text-slate-500">碳水</div>
                                <div className="text-sm font-bold text-slate-900 tabular-nums">
                                  {msg.suggestedGoals.targetCarbsG} g
                                </div>
                              </div>
                              <div className="rounded-xl bg-white/90 border border-emerald-200/70 px-2.5 py-2 text-center">
                                <div className="text-[11px] text-slate-500">脂肪</div>
                                <div className="text-sm font-bold text-slate-900 tabular-nums">
                                  {msg.suggestedGoals.targetFatG} g
                                </div>
                              </div>
                            </div>

                            <button
                              type="button"
                              disabled={goalsApplied || goalsApplying}
                              onClick={() =>
                                void handleApplySuggestedGoals(msg.id, msg.suggestedGoals!)
                              }
                              className={`w-full inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
                                goalsApplied
                                  ? 'bg-emerald-100 text-emerald-800 cursor-default'
                                  : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs'
                              }`}
                            >
                              <CheckCircle2 className="h-4 w-4" />
                              <span>
                                {goalsApplied
                                  ? '已应用为每日目标'
                                  : goalsApplying
                                    ? '正在应用...'
                                    : '一键应用为我的每日目标'}
                              </span>
                            </button>
                          </div>
                        )}

                        {/* Action Card 3: Suggested Single Meal */}
                        {!isUser && msg.suggestedMeal && (
                          <div className="rounded-2xl border border-amber-200 bg-amber-50/75 p-3.5 sm:p-4 space-y-2.5 shadow-xs">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                                <Utensils className="h-4 w-4 text-amber-600" />
                                <span>教练推荐餐食 · {msg.suggestedMeal.title}</span>
                              </div>
                              <span className="text-xs font-bold text-amber-800 tabular-nums">
                                {Math.round(msg.suggestedMeal.calories)} kcal
                              </span>
                            </div>
                            <p className="text-[11px] text-amber-800/90 tabular-nums">
                              {msg.suggestedMeal.portionNote} · 蛋 {msg.suggestedMeal.proteinG}g · 碳{' '}
                              {msg.suggestedMeal.carbsG}g · 脂 {msg.suggestedMeal.fatG}g
                              {(msg.suggestedMeal.sodiumMg ?? 0) > 0
                                ? ` · 钠 ${Math.round(msg.suggestedMeal.sodiumMg ?? 0)}mg`
                                : ''}
                            </p>
                            <button
                              type="button"
                              disabled={mealApplied || mealApplying}
                              onClick={() =>
                                void handleApplySuggestedMeal(msg.id, msg.suggestedMeal!)
                              }
                              className={`w-full inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
                                mealApplied
                                  ? 'bg-emerald-100 text-emerald-800 cursor-default'
                                  : 'bg-amber-600 hover:bg-amber-700 text-white shadow-xs'
                              }`}
                            >
                              <CheckCircle2 className="h-4 w-4" />
                              <span>
                                {mealApplied
                                  ? '已记入今日饮食账单'
                                  : mealApplying
                                    ? '正在入账...'
                                    : '一键记入今日饮食'}
                              </span>
                            </button>
                          </div>
                        )}

                        {/* Action Card 4: Suggested Workout Template */}
                        {!isUser && msg.suggestedTemplate && (
                          <div className="rounded-2xl border border-sky-200 bg-sky-50/75 p-3.5 sm:p-4 space-y-2.5 shadow-xs">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 text-xs font-bold text-sky-900">
                                <Dumbbell className="h-4 w-4 text-sky-600" />
                                <span>教练编排课表 · {msg.suggestedTemplate.name}</span>
                              </div>
                              <span className="text-[11px] font-semibold text-sky-700 tabular-nums">
                                {msg.suggestedTemplate.exercises.length} 个动作 · 约{' '}
                                {msg.suggestedTemplate.defaultDurationMinutes} 分钟
                              </span>
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {msg.suggestedTemplate.exercises.map((ex, idx) => (
                                <span
                                  key={`${ex.name}-${idx}`}
                                  className="rounded-lg bg-white/90 border border-sky-200/70 px-2 py-1 text-[11px] font-medium text-slate-700 tabular-nums"
                                >
                                  {ex.name} {ex.defaultSets}×{ex.defaultReps}
                                  {ex.defaultWeightKg > 0 ? ` (${ex.defaultWeightKg}kg)` : ''}
                                </span>
                              ))}
                            </div>
                            <button
                              type="button"
                              disabled={tplApplied || tplApplying}
                              onClick={() =>
                                void handleApplySuggestedTemplate(msg.id, msg.suggestedTemplate!)
                              }
                              className={`w-full inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
                                tplApplied
                                  ? 'bg-emerald-100 text-emerald-800 cursor-default'
                                  : 'bg-sky-600 hover:bg-sky-700 text-white shadow-xs'
                              }`}
                            >
                              <CheckCircle2 className="h-4 w-4" />
                              <span>
                                {tplApplied
                                  ? '已存入「记运动 -> 我的模板」'
                                  : tplApplying
                                    ? '正在保存模板...'
                                    : '一键存入我的训练模板'}
                              </span>
                            </button>
                          </div>
                        )}

                        {/* Action Card 5: Suggested Carb Cycle Day Switch */}
                        {!isUser && msg.suggestedCarbDay && (
                          <div className="rounded-2xl border border-indigo-200 bg-indigo-50/75 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shadow-xs">
                            <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-900">
                              <RefreshCw className="h-4 w-4 text-indigo-600" />
                              <span>
                                教练建议将今日切换为：{CARB_DAY_NAMES[msg.suggestedCarbDay]}
                              </span>
                            </div>
                            <button
                              type="button"
                              disabled={carbApplied || carbApplying}
                              onClick={() =>
                                void handleApplySuggestedCarbDay(msg.id, msg.suggestedCarbDay!)
                              }
                              className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer shrink-0 ${
                                carbApplied
                                  ? 'bg-emerald-100 text-emerald-800 cursor-default'
                                  : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs'
                              }`}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>
                                {carbApplied
                                  ? '已切换今日碳循环日'
                                  : carbApplying
                                    ? '切换中...'
                                    : '一键切换'}
                              </span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}

              {/* Live SSE Streaming Bubble */}
              {sending && (
                <div className="flex items-start gap-2.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white border border-slate-200 text-emerald-600">
                    <Bot className="h-4 w-4 animate-pulse" />
                  </div>
                  <div className="max-w-[86%] sm:max-w-[78%] rounded-2xl rounded-tl-sm border border-emerald-200/80 bg-white px-4 py-3 text-sm leading-relaxed text-slate-800 whitespace-pre-wrap break-words shadow-xs">
                    {streamingPreviewText ? (
                      <>
                        {streamingPreviewText}
                        <span className="inline-block ml-1 h-3.5 w-1.5 align-middle bg-emerald-500 animate-pulse rounded-xs" />
                      </>
                    ) : (
                      <span className="text-xs text-slate-500">
                        超级教练正在读取你的趋势代谢、本周肌群组数与今日摄入...
                      </span>
                    )}
                  </div>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>

            {chatError && (
              <div className="mx-4 mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-700">
                {chatError}
              </div>
            )}

            {/* Bottom Composer */}
            <form
              onSubmit={handleSubmitForm}
              className="p-3 sm:p-4 bg-white border-t border-slate-100 flex items-center gap-2"
            >
              <input
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                disabled={!aiReady || sending}
                placeholder={
                  aiReady
                    ? '问问教练：我想减脂露腹肌怎么规划？今晚吃什么补蛋白？'
                    : '请先在「档案与系统设置」中配置 AI API Key'
                }
                className="flex-1 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={!aiReady || sending || !inputText.trim()}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 px-4 py-2.5 text-sm font-semibold text-white transition cursor-pointer shrink-0"
              >
                <Send className="h-4 w-4" />
                <span className="hidden sm:inline">发送</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Sub-tab 2: Profile & System Settings */}
      {subTab === 'settings' && <SettingsPanel profile={profile} />}
    </div>
  );
}
