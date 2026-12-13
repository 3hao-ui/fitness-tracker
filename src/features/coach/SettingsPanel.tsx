import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import type { User } from '@supabase/supabase-js';
import {
  Activity,
  Calculator,
  Check,
  ChevronDown,
  ChevronUp,
  Cloud,
  Copy,
  Database,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  LogIn,
  LogOut,
  RefreshCw,
  Save,
  Share2,
  ShieldCheck,
  Sparkles,
  Upload,
  UserPlus,
  Wifi
} from 'lucide-react';
import { exportBackupJson, importBackupJson } from '../../db/backup';
import { profileRepo, weightRepo } from '../../db/database';
import { DEFAULT_TARGET_WATER_ML } from '../../domain/carbCycle';
import {
  DEFAULT_TARGET_POTASSIUM_MG,
  DEFAULT_TARGET_SODIUM_MG,
  sodiumToSaltGrams
} from '../../domain/energy';
import { calculateRecommendedGoals } from '../../domain/metabolism';
import {
  AI_PROVIDER_PRESETS,
  decodeAiShareCode,
  encodeAiShareCode,
  hasValidAiKey,
  useSettingsStore
} from '../../settings/settingsStore';
import { testAiConnection } from '../../ai/aiClient';
import {
  getCurrentSyncUser,
  isSyncConfigured,
  signInWithEmail,
  signOutSync,
  signUpWithEmail,
  SUPABASE_SCHEMA_SQL,
  syncAllTables
} from '../../sync/supabaseSync';
import type {
  ActivityLevel,
  AiProviderType,
  Gender,
  GoalType,
  UserProfile
} from '../../types/models';
import { getTodayDateStr } from '../../utils/date';

export interface SettingsPanelProps {
  profile: UserProfile;
}

const ACTIVITY_OPTIONS: Array<{ value: ActivityLevel; label: string; desc: string }> = [
  { value: 'sedentary', label: '久坐办公', desc: '伏案为主，很少运动' },
  { value: 'light', label: '轻度活动', desc: '每周 1~3 次轻度运动' },
  { value: 'moderate', label: '中度活动', desc: '每周 3~5 次中等训练' },
  { value: 'active', label: '高体力活动', desc: '高频高强度训练' }
];

const GOAL_OPTIONS: Array<{ value: GoalType; label: string; desc: string }> = [
  { value: 'fat_loss', label: '减脂塑形', desc: '稳健热量缺口 · 高蛋白' },
  { value: 'maintain', label: '维持健康', desc: '收支平衡 · 稳定体态' },
  { value: 'muscle_gain', label: '增肌增重', desc: '温和热量盈余 · 促增长' }
];

const AI_PRESET_BUTTONS: Array<{ key: keyof typeof AI_PROVIDER_PRESETS; shortLabel: string }> = [
  { key: 'qwen', shortLabel: '通义千问 Qwen-VL' },
  { key: 'deepseek', shortLabel: 'DeepSeek' },
  { key: 'gemini', shortLabel: 'Google Gemini' },
  { key: 'custom', shortLabel: '自定义 OpenAI 兼容' }
];

interface NoticeState {
  type: 'success' | 'error' | 'info';
  text: string;
}

function clampNumber(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

function formatTimestamp(ts: number): string {
  if (!ts) return '尚未同步';
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function SettingsPanel({ profile }: SettingsPanelProps) {
  const settings = useSettingsStore((state) => state.settings);
  const updateAiConfig = useSettingsStore((state) => state.updateAiConfig);
  const updateSyncConfig = useSettingsStore((state) => state.updateSyncConfig);

  // 1. Profile & Metabolism state
  const [gender, setGender] = useState<Gender>(profile.gender);
  const [ageInput, setAgeInput] = useState(String(profile.age));
  const [heightInput, setHeightInput] = useState(String(profile.heightCm));
  const [weightInput, setWeightInput] = useState(String(profile.weightKg));
  const [activityLevel, setActivityLevel] = useState<ActivityLevel>(profile.activityLevel);
  const [goalType, setGoalType] = useState<GoalType>(profile.goalType);
  const [includeWorkoutInBudget, setIncludeWorkoutInBudget] = useState<boolean>(
    profile.includeWorkoutInBudget
  );
  const [enableCarbCycle, setEnableCarbCycle] = useState<boolean>(
    Boolean(profile.enableCarbCycle)
  );
  const [targetCaloriesInput, setTargetCaloriesInput] = useState(String(profile.targetCalories));
  const [targetProteinInput, setTargetProteinInput] = useState(String(profile.targetProteinG));
  const [targetCarbsInput, setTargetCarbsInput] = useState(String(profile.targetCarbsG));
  const [targetFatInput, setTargetFatInput] = useState(String(profile.targetFatG));
  const [targetSodiumInput, setTargetSodiumInput] = useState(
    String(profile.targetSodiumMg ?? DEFAULT_TARGET_SODIUM_MG)
  );
  const [targetPotassiumInput, setTargetPotassiumInput] = useState(
    String(profile.targetPotassiumMg ?? DEFAULT_TARGET_POTASSIUM_MG)
  );
  const [targetWaterInput, setTargetWaterInput] = useState(
    String(profile.targetWaterMl ?? DEFAULT_TARGET_WATER_ML)
  );
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileNotice, setProfileNotice] = useState<NoticeState | null>(null);

  useEffect(() => {
    setGender(profile.gender);
    setAgeInput(String(profile.age));
    setHeightInput(String(profile.heightCm));
    setWeightInput(String(profile.weightKg));
    setActivityLevel(profile.activityLevel);
    setGoalType(profile.goalType);
    setIncludeWorkoutInBudget(profile.includeWorkoutInBudget);
    setEnableCarbCycle(Boolean(profile.enableCarbCycle));
    setTargetCaloriesInput(String(profile.targetCalories));
    setTargetProteinInput(String(profile.targetProteinG));
    setTargetCarbsInput(String(profile.targetCarbsG));
    setTargetFatInput(String(profile.targetFatG));
    setTargetSodiumInput(String(profile.targetSodiumMg ?? DEFAULT_TARGET_SODIUM_MG));
    setTargetPotassiumInput(String(profile.targetPotassiumMg ?? DEFAULT_TARGET_POTASSIUM_MG));
    setTargetWaterInput(String(profile.targetWaterMl ?? DEFAULT_TARGET_WATER_ML));
  }, [profile]);

  const safeAge = clampNumber(Number(ageInput), 12, 100, profile.age);
  const safeHeightCm = clampNumber(Number(heightInput), 100, 240, profile.heightCm);
  const safeWeightKg = clampNumber(Number(weightInput), 25, 250, profile.weightKg);

  const recommendedPreview = useMemo(
    () =>
      calculateRecommendedGoals({
        gender,
        age: safeAge,
        heightCm: safeHeightCm,
        weightKg: safeWeightKg,
        activityLevel,
        goalType
      }),
    [gender, safeAge, safeHeightCm, safeWeightKg, activityLevel, goalType]
  );

  // 2. AI Config & Share Code state
  const [showApiKey, setShowApiKey] = useState(false);
  const [testingAi, setTestingAi] = useState(false);
  const [aiNotice, setAiNotice] = useState<NoticeState | null>(null);
  const [generatedShareCode, setGeneratedShareCode] = useState('');
  const [importCodeInput, setImportCodeInput] = useState('');
  const [shareNotice, setShareNotice] = useState<NoticeState | null>(null);
  const aiReady = hasValidAiKey(settings.ai);

  // 3. Backup & Restore state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupNotice, setBackupNotice] = useState<NoticeState | null>(null);

  // 4. Supabase Cloud Sync state
  const [syncUser, setSyncUser] = useState<User | null>(null);
  const [checkingSyncUser, setCheckingSyncUser] = useState(false);
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [syncingNow, setSyncingNow] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<number>(settings.sync.lastPulledAt);
  const [syncNotice, setSyncNotice] = useState<NoticeState | null>(null);
  const [showSql, setShowSql] = useState(false);
  const [sqlCopied, setSqlCopied] = useState(false);

  const syncConfigured = isSyncConfigured(settings.sync);

  useEffect(() => {
    if (settings.sync.lastPulledAt > lastSyncedAt) {
      setLastSyncedAt(settings.sync.lastPulledAt);
    }
  }, [settings.sync.lastPulledAt, lastSyncedAt]);

  useEffect(() => {
    let active = true;
    if (!syncConfigured) {
      setSyncUser(null);
      return undefined;
    }
    setCheckingSyncUser(true);
    void getCurrentSyncUser()
      .then((user) => {
        if (active) setSyncUser(user);
      })
      .catch(() => {
        if (active) setSyncUser(null);
      })
      .finally(() => {
        if (active) setCheckingSyncUser(false);
      });
    return () => {
      active = false;
    };
  }, [syncConfigured, settings.sync.supabaseUrl, settings.sync.supabaseAnonKey]);

  const handleRecalculateGoals = () => {
    const rec = calculateRecommendedGoals({
      gender,
      age: safeAge,
      heightCm: safeHeightCm,
      weightKg: safeWeightKg,
      activityLevel,
      goalType
    });
    setTargetCaloriesInput(String(rec.targetCalories));
    setTargetProteinInput(String(rec.targetProteinG));
    setTargetCarbsInput(String(rec.targetCarbsG));
    setTargetFatInput(String(rec.targetFatG));
    setTargetSodiumInput(String(rec.targetSodiumMg ?? DEFAULT_TARGET_SODIUM_MG));
    setTargetPotassiumInput(String(rec.targetPotassiumMg ?? DEFAULT_TARGET_POTASSIUM_MG));
    setTargetWaterInput(String(rec.targetWaterMl ?? DEFAULT_TARGET_WATER_ML));
    setProfileNotice({
      type: 'info',
      text: `已按 Mifflin-St Jeor 科学公式重算：BMR ${rec.bmr} kcal · TDEE ${rec.baseTdee} kcal · 推荐目标 ${rec.targetCalories} kcal（点击「保存个人档案」生效）`
    });
  };

  const handleSaveProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setProfileNotice(null);

    const age = Number(ageInput);
    const heightCm = Number(heightInput);
    const weightKg = Number(weightInput);
    const targetCalories = Math.round(Number(targetCaloriesInput));
    const targetProteinG = Math.round(Number(targetProteinInput));
    const targetCarbsG = Math.round(Number(targetCarbsInput));
    const targetFatG = Math.round(Number(targetFatInput));
    const targetSodiumMg = Math.round(Number(targetSodiumInput));
    const targetPotassiumMg = Math.round(Number(targetPotassiumInput));
    const targetWaterMl = Math.round(Number(targetWaterInput));

    if (!Number.isFinite(age) || age < 10 || age > 110) {
      setProfileNotice({ type: 'error', text: '请输入有效的年龄（10 ~ 110 岁）' });
      return;
    }
    if (!Number.isFinite(heightCm) || heightCm < 100 || heightCm > 250) {
      setProfileNotice({ type: 'error', text: '请输入有效的身高（100 ~ 250 cm）' });
      return;
    }
    if (!Number.isFinite(weightKg) || weightKg < 25 || weightKg > 300) {
      setProfileNotice({ type: 'error', text: '请输入有效的体重（25 ~ 300 kg）' });
      return;
    }
    if (!Number.isFinite(targetCalories) || targetCalories < 800 || targetCalories > 8000) {
      setProfileNotice({ type: 'error', text: '每日目标热量需在 800 ~ 8000 kcal 之间' });
      return;
    }
    if (
      !Number.isFinite(targetProteinG) ||
      targetProteinG < 20 ||
      !Number.isFinite(targetCarbsG) ||
      targetCarbsG < 20 ||
      !Number.isFinite(targetFatG) ||
      targetFatG < 15
    ) {
      setProfileNotice({ type: 'error', text: '请填写合理的三大营养素目标克数' });
      return;
    }
    if (!Number.isFinite(targetSodiumMg) || targetSodiumMg < 200 || targetSodiumMg > 10000) {
      setProfileNotice({ type: 'error', text: '每日钠基础目标需在 200 ~ 10000 mg 之间' });
      return;
    }
    if (
      !Number.isFinite(targetPotassiumMg) ||
      targetPotassiumMg < 500 ||
      targetPotassiumMg > 12000
    ) {
      setProfileNotice({ type: 'error', text: '每日钾目标需在 500 ~ 12000 mg 之间' });
      return;
    }
    if (!Number.isFinite(targetWaterMl) || targetWaterMl < 500 || targetWaterMl > 12000) {
      setProfileNotice({ type: 'error', text: '每日饮水基础目标需在 500 ~ 12000 ml 之间' });
      return;
    }

    try {
      setSavingProfile(true);
      const roundedWeight = Math.round(weightKg * 10) / 10;
      await profileRepo.save({
        gender,
        age: Math.round(age),
        heightCm: Math.round(heightCm * 10) / 10,
        weightKg: roundedWeight,
        activityLevel,
        goalType,
        targetCalories,
        targetProteinG,
        targetCarbsG,
        targetFatG,
        targetSodiumMg,
        targetPotassiumMg,
        targetWaterMl,
        includeWorkoutInBudget,
        enableCarbCycle
      });

      if (Math.abs(roundedWeight - profile.weightKg) >= 0.05) {
        await weightRepo.upsertByDate(getTodayDateStr(), roundedWeight, '档案更新');
      }

      setProfileNotice({
        type: 'success',
        text: '个人档案与每日营养目标已保存，看板与 AI 教练已同步更新。'
      });
    } catch (error) {
      setProfileNotice({
        type: 'error',
        text: error instanceof Error ? error.message : '保存个人档案失败，请重试'
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSelectAiPreset = (presetKey: keyof typeof AI_PROVIDER_PRESETS) => {
    const preset = AI_PROVIDER_PRESETS[presetKey];
    updateAiConfig({ ...preset });
    setAiNotice({
      type: 'info',
      text: `已切换至「${preset.presetName}」，请填写或核对你的 API Key 后测试连接。`
    });
  };

  const handleTestAi = async () => {
    setAiNotice(null);
    try {
      setTestingAi(true);
      const reply = await testAiConnection(settings.ai);
      setAiNotice({
        type: 'success',
        text: `连接成功！模型回复：${reply.slice(0, 80)}`
      });
    } catch (error) {
      setAiNotice({
        type: 'error',
        text: error instanceof Error ? error.message : 'AI 连接测试失败，请检查配置'
      });
    } finally {
      setTestingAi(false);
    }
  };

  const handleGenerateShareCode = async () => {
    setShareNotice(null);
    if (!hasValidAiKey(settings.ai)) {
      setShareNotice({ type: 'error', text: '请先填写有效的 API Key 后再生成小圈子配置码。' });
      return;
    }
    const code = encodeAiShareCode(settings.ai);
    setGeneratedShareCode(code);
    const copied = await copyTextToClipboard(code);
    setShareNotice({
      type: 'success',
      text: copied
        ? '已生成并复制到剪贴板！可直接发给家人/朋友在下方一键导入。'
        : '配置码已生成（浏览器限制自动复制，请长按或全选下方文本框手动复制）。'
    });
  };

  const handleImportShareCode = () => {
    setShareNotice(null);
    const raw = importCodeInput.trim();
    if (!raw) {
      setShareNotice({ type: 'error', text: '请先粘贴好友分享的 CALIFIT-AI:... 配置码。' });
      return;
    }
    try {
      const decoded = decodeAiShareCode(raw);
      updateAiConfig(decoded);
      setImportCodeInput('');
      setShareNotice({
        type: 'success',
        text: `导入成功！已启用「${decoded.presetName || decoded.textModel}」，现在可直接拍照识菜或对话 AI 营养教练。`
      });
    } catch {
      setShareNotice({
        type: 'error',
        text: '配置码格式无效或已损坏，请确认已完整复制 CALIFIT-AI: 开头的全部内容。'
      });
    }
  };

  const handleExportBackup = async () => {
    setBackupNotice(null);
    try {
      setBackupBusy(true);
      const jsonText = await exportBackupJson();
      const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const filename = `califit-backup-${getTodayDateStr()}.json`;
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      URL.revokeObjectURL(url);
      setBackupNotice({
        type: 'success',
        text: `已导出本地备份文件：${filename}`
      });
    } catch (error) {
      setBackupNotice({
        type: 'error',
        text: error instanceof Error ? error.message : '导出备份失败，请重试'
      });
    } finally {
      setBackupBusy(false);
    }
  };

  const handleImportBackupFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setBackupNotice(null);
    try {
      setBackupBusy(true);
      const text = await file.text();
      await importBackupJson(text);
      setBackupNotice({
        type: 'success',
        text: `已成功从「${file.name}」恢复数据！档案、饮食、运动与体重记录已自动刷新。`
      });
    } catch (error) {
      setBackupNotice({
        type: 'error',
        text:
          error instanceof Error
            ? `恢复失败（请确认是本应用导出的 JSON 备份）：${error.message}`
            : '恢复失败，请确认文件格式有效'
      });
    } finally {
      setBackupBusy(false);
    }
  };

  const handleSignIn = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSyncNotice(null);
    if (!emailInput.trim() || !passwordInput) {
      setSyncNotice({ type: 'error', text: '请输入邮箱和密码' });
      return;
    }
    try {
      setAuthBusy(true);
      const user = await signInWithEmail(emailInput, passwordInput);
      setSyncUser(user);
      setPasswordInput('');
      setSyncNotice({
        type: 'success',
        text: `登录成功（${user.email ?? '已认证账号'}），点击「立即双向同步」即可拉取/上传数据。`
      });
    } catch (error) {
      setSyncNotice({
        type: 'error',
        text: error instanceof Error ? error.message : '登录失败，请检查账号密码与 Supabase 配置'
      });
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignUp = async () => {
    setSyncNotice(null);
    if (!emailInput.trim() || passwordInput.length < 6) {
      setSyncNotice({ type: 'error', text: '注册需填写有效邮箱且密码不少于 6 位' });
      return;
    }
    try {
      setAuthBusy(true);
      const result = await signUpWithEmail(emailInput, passwordInput);
      if (result.needsEmailConfirmation) {
        setSyncNotice({
          type: 'info',
          text: '注册请求已提交！请前往邮箱点击验证链接后再返回登录同步。'
        });
      } else {
        setSyncUser(result.user);
        setPasswordInput('');
        setSyncNotice({
          type: 'success',
          text: '注册并登录成功！现在可以点击「立即双向同步」备份到你的 Supabase 云端。'
        });
      }
    } catch (error) {
      setSyncNotice({
        type: 'error',
        text: error instanceof Error ? error.message : '注册失败，请检查邮箱或 Supabase Auth 设置'
      });
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    setSyncNotice(null);
    try {
      setAuthBusy(true);
      await signOutSync();
      setSyncUser(null);
      setSyncNotice({ type: 'info', text: '已退出云端同步账号（本地数据完整保留）。' });
    } catch (error) {
      setSyncNotice({
        type: 'error',
        text: error instanceof Error ? error.message : '退出登录失败'
      });
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSyncNow = async () => {
    setSyncNotice(null);
    try {
      setSyncingNow(true);
      const res = await syncAllTables();
      setLastSyncedAt(res.syncedAt);
      setSyncNotice({
        type: 'success',
        text: `双向同步完成：上传 ${res.pushed} 条本地变更，拉取 ${res.pulled} 条云端记录。`
      });
    } catch (error) {
      setSyncNotice({
        type: 'error',
        text: error instanceof Error ? error.message : '云端同步失败，请检查网络或建表 SQL'
      });
    } finally {
      setSyncingNow(false);
    }
  };

  const handleCopySql = async () => {
    const ok = await copyTextToClipboard(SUPABASE_SCHEMA_SQL);
    if (ok) {
      setSqlCopied(true);
      window.setTimeout(() => setSqlCopied(false), 2500);
    }
  };

  const renderNotice = (notice: NoticeState | null) => {
    if (!notice) return null;
    const toneClass =
      notice.type === 'success'
        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
        : notice.type === 'error'
          ? 'border-rose-200 bg-rose-50 text-rose-700'
          : 'border-sky-200 bg-sky-50 text-sky-800';
    return (
      <div className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium leading-relaxed ${toneClass}`}>
        {notice.text}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Section 1: User Profile & Local Scientific Formula */}
      <section className="rounded-2xl bg-white border border-slate-200/70 shadow-sm p-4 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <Activity className="h-4 w-4" />
              </div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900">
                个人档案与本地科学公式目标测算
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              内置 Mifflin-St Jeor 代谢公式，完全离线可用，无需 AI 即可随时重算每日预算与三大营养素。
            </p>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200/70 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
            <ShieldCheck className="h-3.5 w-3.5" />
            无需 AI · 离线计算
          </span>
        </div>

        <form onSubmit={handleSaveProfile} className="space-y-4">
          {/* Basic body stats */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="col-span-2 sm:col-span-1">
              <label className="block text-xs font-medium text-slate-500 mb-1.5">性别</label>
              <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setGender('male')}
                  className={`rounded-lg py-2 text-sm font-medium transition cursor-pointer ${
                    gender === 'male'
                      ? 'bg-white text-emerald-700 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  男
                </button>
                <button
                  type="button"
                  onClick={() => setGender('female')}
                  className={`rounded-lg py-2 text-sm font-medium transition cursor-pointer ${
                    gender === 'female'
                      ? 'bg-white text-emerald-700 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  女
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="settings-age" className="block text-xs font-medium text-slate-500 mb-1.5">
                年龄 (岁)
              </label>
              <input
                id="settings-age"
                type="number"
                inputMode="numeric"
                min={10}
                max={110}
                value={ageInput}
                onChange={(e) => setAgeInput(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm font-medium text-slate-900 tabular-nums focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>

            <div>
              <label htmlFor="settings-height" className="block text-xs font-medium text-slate-500 mb-1.5">
                身高 (cm)
              </label>
              <input
                id="settings-height"
                type="number"
                inputMode="decimal"
                step="0.5"
                min={100}
                max={250}
                value={heightInput}
                onChange={(e) => setHeightInput(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm font-medium text-slate-900 tabular-nums focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>

            <div className="col-span-2 sm:col-span-1">
              <label htmlFor="settings-weight" className="block text-xs font-medium text-slate-500 mb-1.5">
                体重 (kg)
              </label>
              <input
                id="settings-weight"
                type="number"
                inputMode="decimal"
                step="0.1"
                min={25}
                max={300}
                value={weightInput}
                onChange={(e) => setWeightInput(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm font-medium text-slate-900 tabular-nums focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>
          </div>

          {/* Activity Level */}
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-2">日常活动强度</label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {ACTIVITY_OPTIONS.map((opt) => {
                const selected = activityLevel === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setActivityLevel(opt.value)}
                    className={`rounded-xl border px-3 py-2 text-left transition cursor-pointer ${
                      selected
                        ? 'border-emerald-500 bg-emerald-50/70 ring-1 ring-emerald-500/30'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className={`text-xs font-semibold ${selected ? 'text-emerald-800' : 'text-slate-800'}`}>
                      {opt.label}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{opt.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Goal Type */}
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-2">健身阶段目标</label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {GOAL_OPTIONS.map((opt) => {
                const selected = goalType === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setGoalType(opt.value)}
                    className={`rounded-xl border px-3.5 py-2.5 text-left transition cursor-pointer ${
                      selected
                        ? 'border-emerald-500 bg-emerald-50/70 ring-1 ring-emerald-500/30'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className={`text-xs font-semibold ${selected ? 'text-emerald-800' : 'text-slate-800'}`}>
                      {opt.label}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{opt.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Workout bonus toggle */}
          <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-3">
            <div>
              <div className="text-sm font-semibold text-slate-800">运动消耗计入当日热量预算</div>
              <div className="text-xs text-slate-500 mt-0.5">
                开启后，今日运动消耗的千卡会自动增加到“剩余可吃热量”中。
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={includeWorkoutInBudget}
              onClick={() => setIncludeWorkoutInBudget((prev) => !prev)}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition cursor-pointer ${
                includeWorkoutInBudget ? 'bg-emerald-600' : 'bg-slate-300'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
                  includeWorkoutInBudget ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {/* Opt-in Carb-Cycling toggle */}
          <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-3">
            <div>
              <div className="text-sm font-semibold text-slate-800">
                开启碳循环进阶模式（高/中/低碳日切换）
              </div>
              <div className="text-xs text-slate-500 mt-0.5">
                默认关闭（适合日常减脂与无规律健身人群）；开启后可在首页看板按训练部位切换高碳/中碳/低碳日
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={enableCarbCycle}
              onClick={() => setEnableCarbCycle((prev) => !prev)}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition cursor-pointer ${
                enableCarbCycle ? 'bg-emerald-600' : 'bg-slate-300'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
                  enableCarbCycle ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {/* Manual Targets + Formula Hint */}
          <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5 sm:p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
              <span className="font-semibold text-slate-800">每日营养与热量目标（可手动微调）</span>
              <span className="tabular-nums text-slate-500">
                公式参考：BMR {recommendedPreview.bmr} · TDEE {recommendedPreview.baseTdee} kcal
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div>
                <label htmlFor="settings-cal" className="block text-xs font-medium text-slate-600 mb-1">
                  每日热量 (kcal)
                </label>
                <input
                  id="settings-cal"
                  type="number"
                  inputMode="numeric"
                  value={targetCaloriesInput}
                  onChange={(e) => setTargetCaloriesInput(e.target.value)}
                  className="w-full rounded-xl border border-emerald-200 bg-white px-3 py-2 text-sm font-bold text-emerald-700 tabular-nums focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>
              <div>
                <label htmlFor="settings-protein" className="block text-xs font-medium text-slate-600 mb-1">
                  蛋白质 (g)
                </label>
                <input
                  id="settings-protein"
                  type="number"
                  inputMode="numeric"
                  value={targetProteinInput}
                  onChange={(e) => setTargetProteinInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-900 tabular-nums focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>
              <div>
                <label htmlFor="settings-carbs" className="block text-xs font-medium text-slate-600 mb-1">
                  碳水 (g)
                </label>
                <input
                  id="settings-carbs"
                  type="number"
                  inputMode="numeric"
                  value={targetCarbsInput}
                  onChange={(e) => setTargetCarbsInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-900 tabular-nums focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                />
              </div>
              <div>
                <label htmlFor="settings-fat" className="block text-xs font-medium text-slate-600 mb-1">
                  脂肪 (g)
                </label>
                <input
                  id="settings-fat"
                  type="number"
                  inputMode="numeric"
                  value={targetFatInput}
                  onChange={(e) => setTargetFatInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-900 tabular-nums focus:border-rose-500 focus:outline-none focus:ring-2 focus:ring-rose-500/20"
                />
              </div>
            </div>

            <div className="pt-2 border-t border-slate-200/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="space-y-0.5">
                <label
                  htmlFor="settings-sodium"
                  className="block text-xs font-semibold text-indigo-800"
                >
                  每日钠基础目标 (mg)
                </label>
                <p className="text-[11px] text-slate-500">
                  运动流汗与碳循环日会在看板自动动态加成；按当前活动量推荐{' '}
                  {recommendedPreview.targetSodiumMg ?? DEFAULT_TARGET_SODIUM_MG}mg
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <input
                  id="settings-sodium"
                  type="number"
                  inputMode="numeric"
                  min={200}
                  max={10000}
                  step={50}
                  value={targetSodiumInput}
                  onChange={(e) => setTargetSodiumInput(e.target.value)}
                  className="w-28 rounded-xl border border-indigo-200 bg-white px-3 py-2 text-sm font-bold text-indigo-800 tabular-nums focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
                <span className="rounded-lg bg-indigo-50 border border-indigo-200/70 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 tabular-nums whitespace-nowrap">
                  ≈ {sodiumToSaltGrams(Math.max(0, Number(targetSodiumInput) || 0))} g 食盐
                </span>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-200/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="space-y-0.5">
                <label
                  htmlFor="settings-potassium"
                  className="block text-xs font-semibold text-teal-800"
                >
                  每日钾目标 (mg)
                </label>
                <p className="text-[11px] text-slate-500">
                  日常推荐 3500~4200mg，高钾助细胞内锁水防浮肿
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <input
                  id="settings-potassium"
                  type="number"
                  inputMode="numeric"
                  min={500}
                  max={12000}
                  step={100}
                  value={targetPotassiumInput}
                  onChange={(e) => setTargetPotassiumInput(e.target.value)}
                  className="w-28 rounded-xl border border-teal-200 bg-white px-3 py-2 text-sm font-bold text-teal-800 tabular-nums focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                />
                <span className="rounded-lg bg-teal-50 border border-teal-200/70 px-2.5 py-1.5 text-xs font-semibold text-teal-700 tabular-nums whitespace-nowrap">
                  推荐 {recommendedPreview.targetPotassiumMg ?? DEFAULT_TARGET_POTASSIUM_MG} mg
                </span>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-200/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="space-y-0.5">
                <label
                  htmlFor="settings-water"
                  className="block text-xs font-semibold text-sky-800"
                >
                  每日饮水基础目标 (ml)
                </label>
                <p className="text-[11px] text-slate-500">
                  运动流汗与碳循环日会在看板自动动态加成；按体重与活动量推荐{' '}
                  {recommendedPreview.targetWaterMl ?? DEFAULT_TARGET_WATER_ML}ml
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <input
                  id="settings-water"
                  type="number"
                  inputMode="numeric"
                  min={500}
                  max={12000}
                  step={100}
                  value={targetWaterInput}
                  onChange={(e) => setTargetWaterInput(e.target.value)}
                  className="w-28 rounded-xl border border-sky-200 bg-white px-3 py-2 text-sm font-bold text-sky-800 tabular-nums focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                />
                <span className="rounded-lg bg-sky-50 border border-sky-200/70 px-2.5 py-1.5 text-xs font-semibold text-sky-700 tabular-nums whitespace-nowrap">
                  = {(Math.max(0, Number(targetWaterInput) || 0) / 1000).toFixed(1)} L
                </span>
              </div>
            </div>
          </div>

          {renderNotice(profileNotice)}

          <div className="flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={handleRecalculateGoals}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100/80 px-4 py-2.5 text-sm font-semibold text-emerald-800 transition cursor-pointer"
            >
              <Calculator className="h-4 w-4" />
              <span>用本地科学公式重新计算目标</span>
            </button>
            <button
              type="submit"
              disabled={savingProfile}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-emerald-600/20 transition cursor-pointer"
            >
              <Save className="h-4 w-4" />
              <span>{savingProfile ? '正在保存...' : '保存个人档案'}</span>
            </button>
          </div>
        </form>
      </section>

      {/* Section 2: AI Model Config (Local Only) + Small-Circle Share Code */}
      <section className="rounded-2xl bg-white border border-slate-200/70 shadow-sm p-4 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
                <Sparkles className="h-4 w-4" />
              </div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900">
                AI 模型配置（仅存本地设备，绝不上云）
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              配置后解锁拍照识菜、自然语言力量拆解和 AI 营养教练；密钥仅保存在本机浏览器/App 本地。
            </p>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
              aiReady
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                : 'border-slate-200 bg-slate-50 text-slate-600'
            }`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${aiReady ? 'bg-emerald-500' : 'bg-slate-400'}`} />
            {aiReady ? 'AI 已就绪' : '未配置密钥'}
          </span>
        </div>

        {/* Provider Presets */}
        <div className="space-y-2">
          <div className="text-xs font-semibold text-slate-600">快捷服务商预设</div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {AI_PRESET_BUTTONS.map(({ key, shortLabel }) => {
              const preset = AI_PROVIDER_PRESETS[key];
              const isSelected =
                settings.ai.baseUrl === preset.baseUrl &&
                settings.ai.provider === preset.provider &&
                settings.ai.textModel === preset.textModel;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleSelectAiPreset(key)}
                  className={`rounded-xl border px-3 py-2 text-xs font-semibold transition cursor-pointer ${
                    isSelected
                      ? 'border-emerald-500 bg-emerald-50 text-emerald-800 ring-1 ring-emerald-500/30'
                      : 'border-slate-200 bg-slate-50/70 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {shortLabel}
                </button>
              );
            })}
          </div>
        </div>

        {/* AI Config Form Fields */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="sm:col-span-2">
            <label htmlFor="ai-api-key" className="block text-xs font-medium text-slate-600 mb-1.5">
              API Key
            </label>
            <div className="relative">
              <KeyRound className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="ai-api-key"
                type={showApiKey ? 'text' : 'password'}
                value={settings.ai.apiKey}
                onChange={(e) => updateAiConfig({ apiKey: e.target.value })}
                placeholder="例如 sk-xxxxxxxxxxxxxxxxxxxx 或 Gemini API Key"
                autoComplete="off"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-9 pr-10 py-2.5 text-sm text-slate-900 font-mono focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
              <button
                type="button"
                onClick={() => setShowApiKey((prev) => !prev)}
                aria-label={showApiKey ? '隐藏 API Key' : '显示 API Key'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                {showApiKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label htmlFor="ai-base-url" className="block text-xs font-medium text-slate-600 mb-1.5">
                Base URL
              </label>
              <input
                id="ai-base-url"
                type="url"
                value={settings.ai.baseUrl}
                onChange={(e) => updateAiConfig({ baseUrl: e.target.value })}
                placeholder="https://dashscope.aliyuncs.com/compatible-mode/v1"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm text-slate-900 font-mono focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>

            <div>
              <label htmlFor="ai-provider" className="block text-xs font-medium text-slate-600 mb-1.5">
                协议类型
              </label>
              <select
                id="ai-provider"
                value={settings.ai.provider}
                onChange={(e) => updateAiConfig({ provider: e.target.value as AiProviderType })}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              >
                <option value="openai_compatible">OpenAI 兼容</option>
                <option value="gemini">Google Gemini</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="ai-text-model" className="block text-xs font-medium text-slate-600 mb-1.5">
              文本模型 (textModel)
            </label>
            <input
              id="ai-text-model"
              type="text"
              value={settings.ai.textModel}
              onChange={(e) => updateAiConfig({ textModel: e.target.value })}
              placeholder="如 qwen-plus / deepseek-chat"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm text-slate-900 font-mono focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            />
          </div>

          <div>
            <label htmlFor="ai-vision-model" className="block text-xs font-medium text-slate-600 mb-1.5">
              视觉识菜模型 (visionModel)
            </label>
            <input
              id="ai-vision-model"
              type="text"
              value={settings.ai.visionModel}
              onChange={(e) => updateAiConfig({ visionModel: e.target.value })}
              placeholder="如 qwen-vl-plus / gemini-2.5-flash（不支持可留空）"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm text-slate-900 font-mono focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            />
          </div>
        </div>

        {renderNotice(aiNotice)}

        <div>
          <button
            type="button"
            onClick={() => void handleTestAi()}
            disabled={testingAi}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 px-4 py-2.5 text-sm font-semibold text-white transition cursor-pointer"
          >
            <Wifi className={`h-4 w-4 ${testingAi ? 'animate-pulse' : ''}`} />
            <span>{testingAi ? '正在测试 AI 连接...' : '测试 AI 连接'}</span>
          </button>
        </div>

        {/* Small-circle Share Code Box */}
        <div className="rounded-2xl border border-emerald-200/70 bg-emerald-50/40 p-4 space-y-3.5">
          <div className="flex items-center gap-2">
            <Share2 className="h-4 w-4 text-emerald-700" />
            <h3 className="text-sm font-bold text-slate-900">小圈子共享配置码（亲友免配一键导入）</h3>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            仅限信任的家人或朋友间使用：可将当前 AI 配置打包为 <code className="rounded bg-white px-1 py-0.5 text-[11px] font-mono text-emerald-800">CALIFIT-AI:...</code> 字符串，对方粘贴即可秒用，无需手动填写 Base URL 和模型名。
          </p>

          {aiReady && (
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => void handleGenerateShareCode()}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white transition cursor-pointer"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>生成并复制小圈子配置码</span>
              </button>

              {generatedShareCode && (
                <textarea
                  readOnly
                  rows={2}
                  value={generatedShareCode}
                  onFocus={(e) => e.currentTarget.select()}
                  aria-label="已生成的小圈子配置码"
                  className="w-full rounded-xl border border-emerald-200 bg-white p-2.5 text-[11px] font-mono text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
              )}
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={importCodeInput}
              onChange={(e) => setImportCodeInput(e.target.value)}
              placeholder="在此粘贴好友发来的 CALIFIT-AI:... 配置码"
              className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-mono text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            />
            <button
              type="button"
              onClick={handleImportShareCode}
              className="shrink-0 inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-600 bg-white hover:bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-700 transition cursor-pointer"
            >
              <Check className="h-3.5 w-3.5" />
              <span>粘贴配置码一键导入</span>
            </button>
          </div>

          {renderNotice(shareNotice)}
        </div>
      </section>

      {/* Section 3: Local JSON Backup & Restore */}
      <section className="rounded-2xl bg-white border border-slate-200/70 shadow-sm p-4 sm:p-6 space-y-4">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
            <Database className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900">本地数据备份与恢复</h2>
            <p className="text-xs text-slate-500">
              将个人档案、饮食、收藏菜品、运动与体重记录导出为 JSON 文件，换机或清缓存前随时备份。
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <button
            type="button"
            onClick={() => void handleExportBackup()}
            disabled={backupBusy}
            className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 disabled:opacity-60 px-4 py-2.5 text-sm font-semibold text-slate-800 transition cursor-pointer"
          >
            <Download className="h-4 w-4 text-emerald-600" />
            <span>导出 JSON 备份文件</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={(e) => void handleImportBackupFile(e)}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={backupBusy}
            className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-60 px-4 py-2.5 text-sm font-semibold text-slate-800 transition cursor-pointer"
          >
            <Upload className="h-4 w-4 text-sky-600" />
            <span>选择 JSON 备份恢复</span>
          </button>
        </div>

        {renderNotice(backupNotice)}
      </section>

      {/* Section 4: Optional Supabase Cross-Device Cloud Sync */}
      <section className="rounded-2xl bg-white border border-slate-200/70 shadow-sm p-4 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
              <Cloud className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900">
                Supabase 免费跨端云同步（可选）
              </h2>
              <p className="text-xs text-slate-500">
                在自己的免费 Supabase 项目中开启多端同步；默认开启 RLS 行级隐私隔离，且绝不上传 AI Key 与食物原图。
              </p>
            </div>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
              syncUser
                ? 'border-sky-200 bg-sky-50 text-sky-700'
                : syncConfigured
                  ? 'border-amber-200 bg-amber-50 text-amber-700'
                  : 'border-slate-200 bg-slate-50 text-slate-500'
            }`}
          >
            {syncUser ? '已登录云同步' : syncConfigured ? '已填项目 · 待登录' : '未启用（纯本地）'}
          </span>
        </div>

        {/* Supabase Project URL & Anon Key */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="sync-url" className="block text-xs font-medium text-slate-600 mb-1.5">
              Supabase Project URL
            </label>
            <input
              id="sync-url"
              type="url"
              value={settings.sync.supabaseUrl}
              onChange={(e) => updateSyncConfig({ supabaseUrl: e.target.value })}
              placeholder="https://your-project-id.supabase.co"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm font-mono text-slate-900 focus:border-sky-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20"
            />
          </div>
          <div>
            <label htmlFor="sync-anon-key" className="block text-xs font-medium text-slate-600 mb-1.5">
              Supabase Anon Key
            </label>
            <input
              id="sync-anon-key"
              type="password"
              value={settings.sync.supabaseAnonKey}
              onChange={(e) => updateSyncConfig({ supabaseAnonKey: e.target.value })}
              placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6..."
              autoComplete="off"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm font-mono text-slate-900 focus:border-sky-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20"
            />
          </div>
        </div>

        {/* Account Auth / Sync Actions */}
        {checkingSyncUser ? (
          <div className="rounded-xl bg-slate-50 border border-slate-200/70 px-3.5 py-3 text-xs text-slate-500">
            正在检查 Supabase 登录状态...
          </div>
        ) : syncUser ? (
          <div className="rounded-2xl border border-sky-200/80 bg-sky-50/50 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs text-slate-500">当前同步账号</div>
                <div className="text-sm font-bold text-slate-900">{syncUser.email ?? syncUser.id}</div>
              </div>
              <div className="text-right">
                <div className="text-xs text-slate-500">最近同步时间</div>
                <div className="text-xs font-semibold text-slate-700 tabular-nums">
                  {formatTimestamp(lastSyncedAt)}
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                onClick={() => void handleSyncNow()}
                disabled={syncingNow}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-60 px-4 py-2.5 text-sm font-semibold text-white transition cursor-pointer"
              >
                <RefreshCw className={`h-4 w-4 ${syncingNow ? 'animate-spin' : ''}`} />
                <span>{syncingNow ? '正在双向同步...' : '立即双向同步'}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                disabled={authBusy}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-60 px-4 py-2.5 text-sm font-semibold text-slate-700 transition cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
                <span>退出登录</span>
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSignIn} className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4 space-y-3">
            <div className="text-xs font-semibold text-slate-700">
              账号登录 / 注册（需先在上方填入 Project URL 与 Anon Key）
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="email"
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                placeholder="邮箱地址，如 you@example.com"
                autoComplete="email"
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
              />
              <input
                type="password"
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="密码（注册需至少 6 位）"
                autoComplete="current-password"
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
              />
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <button
                type="submit"
                disabled={authBusy || !syncConfigured}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-50 px-4 py-2 text-sm font-semibold text-white transition cursor-pointer"
              >
                <LogIn className="h-4 w-4" />
                <span>{authBusy ? '处理中...' : '登录同步账号'}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleSignUp()}
                disabled={authBusy || !syncConfigured}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-sky-200 bg-white hover:bg-sky-50 disabled:opacity-50 px-4 py-2 text-sm font-semibold text-sky-700 transition cursor-pointer"
              >
                <UserPlus className="h-4 w-4" />
                <span>注册新账号</span>
              </button>
            </div>
          </form>
        )}

        {renderNotice(syncNotice)}

        {/* Collapsible Supabase Schema & RLS SQL */}
        <div className="rounded-2xl border border-slate-200/80 overflow-hidden">
          <button
            type="button"
            onClick={() => setShowSql((prev) => !prev)}
            className="w-full flex items-center justify-between gap-2 bg-slate-50 hover:bg-slate-100/80 px-4 py-3 text-left text-xs font-semibold text-slate-700 transition cursor-pointer"
          >
            <span>查看 / 复制 Supabase 建表与 RLS 隐私隔离 SQL</span>
            {showSql ? <ChevronUp className="h-4 w-4 text-slate-500" /> : <ChevronDown className="h-4 w-4 text-slate-500" />}
          </button>

          {showSql && (
            <div className="p-3.5 bg-slate-950 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-400">
                  粘贴至 Supabase 控制台 → SQL Editor → Run 即可完成初始化
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopySql()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-white transition cursor-pointer"
                >
                  {sqlCopied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{sqlCopied ? '已复制 SQL' : '复制 SQL'}</span>
                </button>
              </div>
              <pre className="max-h-72 overflow-auto rounded-xl bg-slate-900 p-3 text-[11px] leading-relaxed text-emerald-200 font-mono whitespace-pre">
                {SUPABASE_SCHEMA_SQL}
              </pre>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
