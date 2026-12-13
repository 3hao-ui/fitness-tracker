import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Activity, Flame, RotateCcw, ShieldCheck, Sparkles, Target } from 'lucide-react';
import { profileRepo, weightRepo } from '../../db/database';
import { DEFAULT_TARGET_WATER_ML } from '../../domain/carbCycle';
import {
  DEFAULT_TARGET_POTASSIUM_MG,
  DEFAULT_TARGET_SODIUM_MG,
  sodiumToSaltGrams
} from '../../domain/energy';
import { calculateRecommendedGoals } from '../../domain/metabolism';
import type { ActivityLevel, Gender, GoalType, UserProfile } from '../../types/models';
import { getTodayDateStr } from '../../utils/date';

export interface ProfileSetupModalProps {
  onCompleted?: (profile: UserProfile) => void;
}

const ACTIVITY_OPTIONS: Array<{
  value: ActivityLevel;
  label: string;
  desc: string;
}> = [
  { value: 'sedentary', label: '久坐办公', desc: '日常伏案为主，很少运动' },
  { value: 'light', label: '轻度活动', desc: '每周 1~3 次轻度运动或步行' },
  { value: 'moderate', label: '中度活动', desc: '每周 3~5 次中等强度训练' },
  { value: 'active', label: '高体力活动', desc: '每天高强度锻炼或体力工作' }
];

const GOAL_OPTIONS: Array<{
  value: GoalType;
  label: string;
  desc: string;
}> = [
  { value: 'fat_loss', label: '减脂塑形', desc: '稳健热量缺口 · 高蛋白保肌' },
  { value: 'maintain', label: '维持健康', desc: '收支平衡 · 稳定体态精力' },
  { value: 'muscle_gain', label: '增肌增重', desc: '温和热量盈余 · 促进增长' }
];

function clampNumber(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

export function ProfileSetupModal({ onCompleted }: ProfileSetupModalProps) {
  const [gender, setGender] = useState<Gender>('male');
  const [ageInput, setAgeInput] = useState('28');
  const [heightInput, setHeightInput] = useState('172');
  const [weightInput, setWeightInput] = useState('68');
  const [activityLevel, setActivityLevel] = useState<ActivityLevel>('light');
  const [goalType, setGoalType] = useState<GoalType>('fat_loss');

  const safeAge = clampNumber(Number(ageInput), 12, 100, 28);
  const safeHeightCm = clampNumber(Number(heightInput), 100, 240, 172);
  const safeWeightKg = clampNumber(Number(weightInput), 25, 250, 68);

  const recommended = useMemo(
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

  const [isCustomTargets, setIsCustomTargets] = useState(false);
  const [targetCaloriesInput, setTargetCaloriesInput] = useState(
    String(recommended.targetCalories)
  );
  const [targetProteinInput, setTargetProteinInput] = useState(String(recommended.targetProteinG));
  const [targetCarbsInput, setTargetCarbsInput] = useState(String(recommended.targetCarbsG));
  const [targetFatInput, setTargetFatInput] = useState(String(recommended.targetFatG));
  const [targetSodiumInput, setTargetSodiumInput] = useState(
    String(recommended.targetSodiumMg ?? DEFAULT_TARGET_SODIUM_MG)
  );
  const [targetPotassiumInput, setTargetPotassiumInput] = useState(
    String(recommended.targetPotassiumMg ?? DEFAULT_TARGET_POTASSIUM_MG)
  );
  const [targetWaterInput, setTargetWaterInput] = useState(
    String(recommended.targetWaterMl ?? DEFAULT_TARGET_WATER_ML)
  );

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isCustomTargets) {
      setTargetCaloriesInput(String(recommended.targetCalories));
      setTargetProteinInput(String(recommended.targetProteinG));
      setTargetCarbsInput(String(recommended.targetCarbsG));
      setTargetFatInput(String(recommended.targetFatG));
      setTargetSodiumInput(String(recommended.targetSodiumMg ?? DEFAULT_TARGET_SODIUM_MG));
      setTargetPotassiumInput(
        String(recommended.targetPotassiumMg ?? DEFAULT_TARGET_POTASSIUM_MG)
      );
      setTargetWaterInput(String(recommended.targetWaterMl ?? DEFAULT_TARGET_WATER_ML));
    }
  }, [recommended, isCustomTargets]);

  const handleResetToRecommended = () => {
    setIsCustomTargets(false);
    setTargetCaloriesInput(String(recommended.targetCalories));
    setTargetProteinInput(String(recommended.targetProteinG));
    setTargetCarbsInput(String(recommended.targetCarbsG));
    setTargetFatInput(String(recommended.targetFatG));
    setTargetSodiumInput(String(recommended.targetSodiumMg ?? DEFAULT_TARGET_SODIUM_MG));
    setTargetPotassiumInput(String(recommended.targetPotassiumMg ?? DEFAULT_TARGET_POTASSIUM_MG));
    setTargetWaterInput(String(recommended.targetWaterMl ?? DEFAULT_TARGET_WATER_ML));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);

    const age = Number(ageInput);
    const heightCm = Number(heightInput);
    const weightKg = Number(weightInput);
    const targetCalories = Math.round(Number(targetCaloriesInput));
    const targetProteinG = Math.round(Number(targetProteinInput));
    const targetCarbsG = Math.round(Number(targetCarbsInput));
    const targetFatG = Math.round(Number(targetFatInput));
    const parsedSodium = Math.round(Number(targetSodiumInput));
    const targetSodiumMg =
      Number.isFinite(parsedSodium) && parsedSodium >= 200 && parsedSodium <= 10000
        ? parsedSodium
        : (recommended.targetSodiumMg ?? DEFAULT_TARGET_SODIUM_MG);
    const parsedPotassium = Math.round(Number(targetPotassiumInput));
    const targetPotassiumMg =
      Number.isFinite(parsedPotassium) && parsedPotassium >= 500 && parsedPotassium <= 12000
        ? parsedPotassium
        : (recommended.targetPotassiumMg ?? DEFAULT_TARGET_POTASSIUM_MG);
    const parsedWater = Math.round(Number(targetWaterInput));
    const targetWaterMl =
      Number.isFinite(parsedWater) && parsedWater >= 500 && parsedWater <= 12000
        ? parsedWater
        : (recommended.targetWaterMl ?? DEFAULT_TARGET_WATER_ML);

    if (!Number.isFinite(age) || age < 10 || age > 110) {
      setErrorMessage('请输入有效的年龄（10 ~ 110 岁）');
      return;
    }
    if (!Number.isFinite(heightCm) || heightCm < 100 || heightCm > 250) {
      setErrorMessage('请输入有效的身高（100 ~ 250 cm）');
      return;
    }
    if (!Number.isFinite(weightKg) || weightKg < 25 || weightKg > 300) {
      setErrorMessage('请输入有效的体重（25 ~ 300 kg）');
      return;
    }
    if (!Number.isFinite(targetCalories) || targetCalories < 800 || targetCalories > 8000) {
      setErrorMessage('每日目标热量需在 800 ~ 8000 kcal 之间');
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
      setErrorMessage('请填写合理的三大营养素目标克数');
      return;
    }

    try {
      setSubmitting(true);
      const savedProfile = await profileRepo.save({
        gender,
        age: Math.round(age),
        heightCm: Math.round(heightCm * 10) / 10,
        weightKg: Math.round(weightKg * 10) / 10,
        activityLevel,
        goalType,
        targetCalories,
        targetProteinG,
        targetCarbsG,
        targetFatG,
        targetSodiumMg,
        targetPotassiumMg,
        targetWaterMl,
        includeWorkoutInBudget: true,
        enableCarbCycle: false
      });

      await weightRepo.upsertByDate(
        getTodayDateStr(),
        Math.round(weightKg * 10) / 10,
        '初始体重'
      );

      onCompleted?.(savedProfile);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : '保存档案失败，请重试');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-sm p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-setup-title"
    >
      <div className="my-auto w-full max-w-2xl rounded-3xl bg-white border border-slate-200/80 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="bg-gradient-to-r from-emerald-500 via-emerald-600 to-teal-600 px-5 py-5 sm:px-7 sm:py-6 text-white">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-medium backdrop-blur-sm mb-3">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>100% 本地离线计算 · 无需注册与 API Key</span>
          </div>
          <h1 id="profile-setup-title" className="text-xl sm:text-2xl font-bold tracking-tight">
            欢迎来到热量账本 · CaliFit
          </h1>
          <p className="mt-1.5 text-sm text-emerald-50/95">
            填写你的基础身体参数，系统会实时推算基础代谢与每日营养目标，后续随时可微调。
          </p>
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-7 space-y-5 max-h-[82vh] overflow-y-auto">
          {/* Basic body stats */}
          <section className="space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
              <Activity className="h-4 w-4 text-emerald-600" />
              <span>基础身体数据</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {/* Gender */}
              <div className="col-span-2 sm:col-span-1">
                <label className="block text-xs font-medium text-slate-500 mb-1.5">性别</label>
                <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => setGender('male')}
                    className={`rounded-lg py-2 text-sm font-medium transition ${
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
                    className={`rounded-lg py-2 text-sm font-medium transition ${
                      gender === 'female'
                        ? 'bg-white text-emerald-700 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    女
                  </button>
                </div>
              </div>

              {/* Age */}
              <div>
                <label
                  htmlFor="setup-age"
                  className="block text-xs font-medium text-slate-500 mb-1.5"
                >
                  年龄 (岁)
                </label>
                <input
                  id="setup-age"
                  type="number"
                  inputMode="numeric"
                  min={10}
                  max={110}
                  value={ageInput}
                  onChange={(e) => setAgeInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm font-medium text-slate-900 tabular-nums focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  required
                />
              </div>

              {/* Height */}
              <div>
                <label
                  htmlFor="setup-height"
                  className="block text-xs font-medium text-slate-500 mb-1.5"
                >
                  身高 (cm)
                </label>
                <input
                  id="setup-height"
                  type="number"
                  inputMode="decimal"
                  step="0.5"
                  min={100}
                  max={250}
                  value={heightInput}
                  onChange={(e) => setHeightInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm font-medium text-slate-900 tabular-nums focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  required
                />
              </div>

              {/* Weight */}
              <div className="col-span-2 sm:col-span-1">
                <label
                  htmlFor="setup-weight"
                  className="block text-xs font-medium text-slate-500 mb-1.5"
                >
                  当前体重 (kg)
                </label>
                <input
                  id="setup-weight"
                  type="number"
                  inputMode="decimal"
                  step="0.1"
                  min={25}
                  max={300}
                  value={weightInput}
                  onChange={(e) => setWeightInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm font-medium text-slate-900 tabular-nums focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  required
                />
              </div>
            </div>
          </section>

          {/* Activity Level */}
          <section className="space-y-2.5">
            <label className="block text-sm font-semibold text-slate-800">日常活动强度</label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {ACTIVITY_OPTIONS.map((option) => {
                const selected = activityLevel === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setActivityLevel(option.value)}
                    className={`text-left rounded-xl border px-3.5 py-2.5 transition ${
                      selected
                        ? 'border-emerald-500 bg-emerald-50/70 ring-1 ring-emerald-500/30'
                        : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60'
                    }`}
                  >
                    <div
                      className={`text-sm font-semibold ${
                        selected ? 'text-emerald-800' : 'text-slate-800'
                      }`}
                    >
                      {option.label}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">{option.desc}</div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Goal Type */}
          <section className="space-y-2.5">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
              <Target className="h-4 w-4 text-emerald-600" />
              <span>阶段目标</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {GOAL_OPTIONS.map((option) => {
                const selected = goalType === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setGoalType(option.value)}
                    className={`text-left rounded-xl border px-3.5 py-2.5 transition ${
                      selected
                        ? 'border-emerald-500 bg-emerald-50/70 ring-1 ring-emerald-500/30'
                        : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60'
                    }`}
                  >
                    <div
                      className={`text-sm font-semibold ${
                        selected ? 'text-emerald-800' : 'text-slate-800'
                      }`}
                    >
                      {option.label}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">{option.desc}</div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Live Metabolism Preview & Editable Daily Targets */}
          <section className="rounded-2xl bg-slate-50 border border-slate-200/80 p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Flame className="h-4 w-4 text-emerald-600" />
                <span className="text-sm font-semibold text-slate-800">
                  实时代谢与每日目标预览
                </span>
              </div>
              {isCustomTargets && (
                <button
                  type="button"
                  onClick={handleResetToRecommended}
                  className="inline-flex items-center gap-1 rounded-lg bg-white border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:text-emerald-700 hover:border-emerald-300 transition"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>恢复公式推荐</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl bg-white border border-slate-200/70 px-3.5 py-2.5">
                <div className="text-xs text-slate-500">基础代谢 (BMR)</div>
                <div className="mt-0.5 text-lg font-bold text-slate-900 tabular-nums">
                  {recommended.bmr}{' '}
                  <span className="text-xs font-normal text-slate-500">kcal/天</span>
                </div>
              </div>
              <div className="rounded-xl bg-white border border-slate-200/70 px-3.5 py-2.5">
                <div className="text-xs text-slate-500">日常总消耗 (Base TDEE)</div>
                <div className="mt-0.5 text-lg font-bold text-slate-900 tabular-nums">
                  {recommended.baseTdee}{' '}
                  <span className="text-xs font-normal text-slate-500">kcal/天</span>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>每日预算与三大营养素（可直接手动微调）</span>
                <span className="text-emerald-700 font-medium">
                  {isCustomTargets ? '已自定义' : '公式自动推荐'}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div>
                  <label
                    htmlFor="setup-target-cal"
                    className="block text-xs font-medium text-slate-600 mb-1"
                  >
                    目标热量 (kcal)
                  </label>
                  <input
                    id="setup-target-cal"
                    type="number"
                    inputMode="numeric"
                    value={targetCaloriesInput}
                    onChange={(e) => {
                      setIsCustomTargets(true);
                      setTargetCaloriesInput(e.target.value);
                    }}
                    className="w-full rounded-xl border border-emerald-200 bg-white px-3 py-2 text-sm font-bold text-emerald-700 tabular-nums focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  />
                </div>
                <div>
                  <label
                    htmlFor="setup-target-protein"
                    className="block text-xs font-medium text-slate-600 mb-1"
                  >
                    蛋白质 (g)
                  </label>
                  <input
                    id="setup-target-protein"
                    type="number"
                    inputMode="numeric"
                    value={targetProteinInput}
                    onChange={(e) => {
                      setIsCustomTargets(true);
                      setTargetProteinInput(e.target.value);
                    }}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-900 tabular-nums focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  />
                </div>
                <div>
                  <label
                    htmlFor="setup-target-carbs"
                    className="block text-xs font-medium text-slate-600 mb-1"
                  >
                    碳水 (g)
                  </label>
                  <input
                    id="setup-target-carbs"
                    type="number"
                    inputMode="numeric"
                    value={targetCarbsInput}
                    onChange={(e) => {
                      setIsCustomTargets(true);
                      setTargetCarbsInput(e.target.value);
                    }}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-900 tabular-nums focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                  />
                </div>
                <div>
                  <label
                    htmlFor="setup-target-fat"
                    className="block text-xs font-medium text-slate-600 mb-1"
                  >
                    脂肪 (g)
                  </label>
                  <input
                    id="setup-target-fat"
                    type="number"
                    inputMode="numeric"
                    value={targetFatInput}
                    onChange={(e) => {
                      setIsCustomTargets(true);
                      setTargetFatInput(e.target.value);
                    }}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-900 tabular-nums focus:border-rose-500 focus:outline-none focus:ring-2 focus:ring-rose-500/20"
                  />
                </div>
              </div>

              <div className="pt-2 space-y-2.5 border-t border-slate-200/70">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <label
                    htmlFor="setup-target-sodium"
                    className="text-xs font-medium text-indigo-800"
                  >
                    每日钠基础目标 (mg) · 按活动量推荐{' '}
                    {recommended.targetSodiumMg ?? DEFAULT_TARGET_SODIUM_MG}mg
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id="setup-target-sodium"
                      type="number"
                      inputMode="numeric"
                      min={200}
                      max={10000}
                      step={50}
                      value={targetSodiumInput}
                      onChange={(e) => {
                        setIsCustomTargets(true);
                        setTargetSodiumInput(e.target.value);
                      }}
                      className="w-28 rounded-xl border border-indigo-200 bg-white px-3 py-1.5 text-sm font-semibold text-indigo-800 tabular-nums focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    />
                    <span className="text-xs font-medium text-indigo-700 tabular-nums">
                      ≈ {sodiumToSaltGrams(Math.max(0, Number(targetSodiumInput) || 0))}g 盐
                    </span>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <label
                    htmlFor="setup-target-potassium"
                    className="text-xs font-medium text-teal-800"
                  >
                    每日钾目标 (mg) · 按活动量推荐{' '}
                    {recommended.targetPotassiumMg ?? DEFAULT_TARGET_POTASSIUM_MG}mg
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id="setup-target-potassium"
                      type="number"
                      inputMode="numeric"
                      min={500}
                      max={12000}
                      step={100}
                      value={targetPotassiumInput}
                      onChange={(e) => {
                        setIsCustomTargets(true);
                        setTargetPotassiumInput(e.target.value);
                      }}
                      className="w-28 rounded-xl border border-teal-200 bg-white px-3 py-1.5 text-sm font-semibold text-teal-800 tabular-nums focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                    />
                    <span className="text-xs font-medium text-teal-700">助锁水消肿</span>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <label
                    htmlFor="setup-target-water"
                    className="text-xs font-medium text-sky-800"
                  >
                    每日饮水基础目标 (ml) · 按体重与活动量推荐{' '}
                    {recommended.targetWaterMl ?? DEFAULT_TARGET_WATER_ML}ml
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id="setup-target-water"
                      type="number"
                      inputMode="numeric"
                      min={500}
                      max={12000}
                      step={100}
                      value={targetWaterInput}
                      onChange={(e) => {
                        setIsCustomTargets(true);
                        setTargetWaterInput(e.target.value);
                      }}
                      className="w-28 rounded-xl border border-sky-200 bg-white px-3 py-1.5 text-sm font-semibold text-sky-800 tabular-nums focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                    />
                    <span className="text-xs font-medium text-sky-700 tabular-nums">
                      = {(Math.max(0, Number(targetWaterInput) || 0) / 1000).toFixed(1)} L
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {errorMessage && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-medium text-rose-700">
              {errorMessage}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] disabled:opacity-60 px-5 py-3.5 text-base font-semibold text-white shadow-md shadow-emerald-600/20 transition cursor-pointer"
          >
            <Sparkles className="h-4 w-4" />
            <span>{submitting ? '正在创建个人账本...' : '开启我的热量账本'}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
