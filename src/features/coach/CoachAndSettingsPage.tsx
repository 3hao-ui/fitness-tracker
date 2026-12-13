import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Bot,
  CheckCircle2,
  Flame,
  KeyRound,
  Send,
  Settings,
  ShieldCheck,
  Sparkles,
  Target,
  Trash2,
  User as UserIcon
} from 'lucide-react';
import { askNutritionCoach } from '../../ai/aiClient';
import {
  chatRepo,
  dailyStatusRepo,
  mealRepo,
  profileRepo,
  workoutRepo
} from '../../db/database';
import { DEFAULT_TARGET_WATER_ML } from '../../domain/carbCycle';
import {
  DEFAULT_TARGET_POTASSIUM_MG,
  DEFAULT_TARGET_SODIUM_MG,
  summarizeDailyEnergy
} from '../../domain/energy';
import { hasValidAiKey, useSettingsStore } from '../../settings/settingsStore';
import type { CarbDayType, RecommendedGoals, UserProfile } from '../../types/models';
import { formatDisplayDate, getTodayDateStr } from '../../utils/date';
import { SettingsPanel } from './SettingsPanel';

export interface CoachAndSettingsPageProps {
  selectedDate: string;
  profile: UserProfile;
  initialSubTab?: 'chat' | 'settings';
  subTabRequestKey?: number;
}

const QUICK_PROMPTS = [
  '根据我的身高体重评估每日推荐热量和三大营养素',
  '结合我今天已经吃的食物，晚饭吃什么能补齐蛋白质且不超热量？',
  '减脂平台期怎么调整饮食和运动？'
] as const;

export function CoachAndSettingsPage({
  selectedDate,
  profile,
  initialSubTab = 'chat',
  subTabRequestKey = 0
}: CoachAndSettingsPageProps) {
  const [subTab, setSubTab] = useState<'chat' | 'settings'>(initialSubTab);
  const [inputText, setInputText] = useState('');
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [appliedMessageIds, setAppliedMessageIds] = useState<Record<string, boolean>>({});
  const [applyingMessageId, setApplyingMessageId] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const settings = useSettingsStore((state) => state.settings);
  const aiReady = hasValidAiKey(settings.ai);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab, subTabRequestKey]);

  const dailyMeals =
    useLiveQuery(() => mealRepo.listByDate(selectedDate), [selectedDate]) ?? [];
  const dailyWorkouts =
    useLiveQuery(() => workoutRepo.listByDate(selectedDate), [selectedDate]) ?? [];
  const dailyStatus = useLiveQuery(() => dailyStatusRepo.getByDate(selectedDate), [selectedDate]);
  const messages = useLiveQuery(() => chatRepo.listAll(), []) ?? [];

  const carbCycleEnabled = Boolean(profile.enableCarbCycle);
  const effectiveCarbDayType: CarbDayType = carbCycleEnabled
    ? (dailyStatus?.carbDayType ?? 'standard')
    : 'standard';

  const summary = useMemo(
    () => summarizeDailyEnergy(profile, dailyMeals, dailyWorkouts, effectiveCarbDayType),
    [profile, dailyMeals, dailyWorkouts, effectiveCarbDayType]
  );

  useEffect(() => {
    if (subTab === 'chat') {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages.length, sending, subTab]);

  const handleSendMessage = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || sending || !aiReady) return;

    setChatError(null);
    setInputText('');

    try {
      setSending(true);
      const priorHistory = messages;
      await chatRepo.add({
        role: 'user',
        content: trimmed
      });

      const reply = await askNutritionCoach(settings.ai, {
        profile,
        dailySummary: summary,
        history: priorHistory,
        userPrompt: trimmed
      });

      await chatRepo.add({
        role: 'assistant',
        content: reply.cleanText,
        suggestedGoals: reply.suggestedGoals
      });
    } catch (error) {
      setChatError(
        error instanceof Error ? error.message : '请求 AI 营养教练失败，请稍后重试'
      );
    } finally {
      setSending(false);
    }
  };

  const handleSubmitForm = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void handleSendMessage(inputText);
  };

  const handleApplySuggestedGoals = async (messageId: string, goals: RecommendedGoals) => {
    try {
      setApplyingMessageId(messageId);
      setChatError(null);
      await profileRepo.save({
        gender: profile.gender,
        age: profile.age,
        heightCm: profile.heightCm,
        weightKg: profile.weightKg,
        activityLevel: profile.activityLevel,
        goalType: profile.goalType,
        includeWorkoutInBudget: profile.includeWorkoutInBudget,
        enableCarbCycle: profile.enableCarbCycle,
        targetCalories: Math.round(goals.targetCalories),
        targetProteinG: Math.round(goals.targetProteinG),
        targetCarbsG: Math.round(goals.targetCarbsG),
        targetFatG: Math.round(goals.targetFatG),
        targetSodiumMg: goals.targetSodiumMg ?? profile.targetSodiumMg ?? DEFAULT_TARGET_SODIUM_MG,
        targetPotassiumMg:
          goals.targetPotassiumMg ?? profile.targetPotassiumMg ?? DEFAULT_TARGET_POTASSIUM_MG,
        targetWaterMl: goals.targetWaterMl ?? profile.targetWaterMl ?? DEFAULT_TARGET_WATER_ML
      });
      setAppliedMessageIds((prev) => ({ ...prev, [messageId]: true }));
    } catch (error) {
      setChatError(error instanceof Error ? error.message : '应用目标失败，请重试');
    } finally {
      setApplyingMessageId(null);
    }
  };

  const handleClearChat = async () => {
    if (sending || messages.length === 0) return;
    await chatRepo.clear();
    setAppliedMessageIds({});
    setChatError(null);
  };

  const isToday = selectedDate === getTodayDateStr();

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Top Header & Segmented Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            {subTab === 'chat' ? 'AI 私人营养教练' : '档案与系统设置'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            {subTab === 'chat'
              ? '自动关联你的身体档案与当日实时热量进度，定制中式饮食与训练建议'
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

      {/* Sub-tab 1: AI Nutrition Coach */}
      {subTab === 'chat' && (
        <div className="space-y-4">
          {/* Live Context Banner */}
          <div className="rounded-2xl border border-emerald-200/80 bg-gradient-to-r from-emerald-50 via-teal-50/70 to-white px-4 py-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm font-medium text-emerald-900">
              <Flame className="h-4 w-4 text-emerald-600 shrink-0" />
              {carbCycleEnabled && effectiveCarbDayType !== 'standard' && (
                <span className="rounded-full bg-white/90 border border-emerald-200/80 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                  {summary.effectiveTargets.shortLabel}
                </span>
              )}
              <span className="tabular-nums">
                {isToday ? '今日' : `${formatDisplayDate(selectedDate)} `}已摄入{' '}
                <strong>{summary.intakeCalories}</strong> kcal · 剩余{' '}
                <strong>{summary.remainingCalories}</strong> kcal · 蛋白质{' '}
                <strong>
                  {summary.proteinG}/{summary.effectiveTargets.targetProteinG}g
                </strong>
              </span>
            </div>
            <span className="text-[11px] font-medium text-emerald-700/90">
              对话时自动注入此实时进度
            </span>
          </div>

          {/* Empty State when AI Key is not configured */}
          {!aiReady && (
            <div className="rounded-2xl bg-white border border-slate-200/80 shadow-sm p-6 sm:p-8 text-center space-y-4">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
                <ShieldCheck className="h-6 w-6" />
              </div>
              <div className="space-y-1.5 max-w-lg mx-auto">
                <h2 className="text-base sm:text-lg font-bold text-slate-900">
                  无需 API Key，核心记录功能已 100% 离线可用
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
                  你现在依然可以使用内置科学公式测算每日目标、130+ 中式常见食物库、有氧与力量训练记录及体重趋势看板。如需解锁「AI 营养教练问答」「拍照识菜」和「自然语言训练拆解」，只需填写自己的 API Key 或粘贴好友分享的配置码。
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
              <span className="text-xs font-semibold text-slate-500">快捷提问</span>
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
            <div className="p-4 sm:p-5 space-y-4 min-h-[280px] max-h-[52vh] overflow-y-auto bg-slate-50/40">
              {messages.length === 0 ? (
                <div className="h-full min-h-[220px] flex flex-col items-center justify-center text-center text-slate-400 space-y-2 px-4">
                  <Bot className="h-9 w-9 text-emerald-500/70" />
                  <p className="text-sm font-medium text-slate-600">
                    {aiReady
                      ? '点击上方快捷提问，或直接输入你想咨询的饮食与训练问题'
                      : '配置好 AI 密钥后，即可在这里与私人营养教练对话'}
                  </p>
                  <p className="text-xs text-slate-400 max-w-md">
                    教练已了解你的身高体重、活动水平、阶段目标和当日已摄入的三大营养素，回复目标建议时还支持一键应用。
                  </p>
                </div>
              ) : (
                messages.map((msg) => {
                  const isUser = msg.role === 'user';
                  const applied = Boolean(appliedMessageIds[msg.id]);
                  const applying = applyingMessageId === msg.id;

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

                      <div className={`max-w-[85%] sm:max-w-[78%] space-y-2.5 ${isUser ? 'items-end' : 'items-start'}`}>
                        <div
                          className={`rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap break-words ${
                            isUser
                              ? 'bg-emerald-600 text-white rounded-tr-sm'
                              : 'bg-white border border-slate-200/80 text-slate-800 rounded-tl-sm shadow-xs'
                          }`}
                        >
                          {msg.content}
                        </div>

                        {/* Embedded Suggested Goals Card */}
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
                              disabled={applied || applying}
                              onClick={() =>
                                void handleApplySuggestedGoals(msg.id, msg.suggestedGoals!)
                              }
                              className={`w-full inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
                                applied
                                  ? 'bg-emerald-100 text-emerald-800 cursor-default'
                                  : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs'
                              }`}
                            >
                              <CheckCircle2 className="h-4 w-4" />
                              <span>
                                {applied
                                  ? '已应用为每日目标'
                                  : applying
                                    ? '正在应用...'
                                    : '一键应用为我的每日目标'}
                              </span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}

              {sending && (
                <div className="flex items-start gap-2.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white border border-slate-200 text-emerald-600">
                    <Bot className="h-4 w-4 animate-pulse" />
                  </div>
                  <div className="rounded-2xl rounded-tl-sm border border-slate-200/80 bg-white px-4 py-3 text-xs text-slate-500">
                    营养教练正在结合你的今日摄入思考中...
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
                    ? '问问教练：今晚怎么吃高蛋白？今天练背安排合理吗？'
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
