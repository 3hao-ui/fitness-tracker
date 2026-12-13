import { useMemo, useState, type FormEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  CalendarRange,
  Check,
  Edit3,
  Flag,
  ShieldCheck,
  Sparkles,
  TrendingDown,
  TrendingUp,
  X
} from 'lucide-react';
import { bodyMeasurementRepo, profileRepo, weightRepo } from '../../db/database';
import { computeWeightTrendSeries, evaluateWeeklyWeightRate } from '../../domain/adaptiveTdee';
import { calculateRecommendedGoals } from '../../domain/metabolism';
import {
  buildDefaultPhasePreset,
  evaluatePhaseProgress,
  PHASE_TYPE_META
} from '../../domain/periodization';
import type { FitnessPhasePlan, FitnessPhaseType, UserProfile } from '../../types/models';

export interface PhaseTrackerCardProps {
  selectedDate: string;
  profile: UserProfile;
}

const PHASE_TYPE_OPTIONS: Array<{
  type: FitnessPhaseType;
  label: string;
  badge: string;
  activeClass: string;
  pillClass: string;
}> = [
  {
    type: 'cut',
    label: '🔥 腹肌刷脂期',
    badge: '🔥 刷脂期',
    activeClass: 'bg-rose-600 text-white border-rose-600 shadow-sm shadow-rose-600/20',
    pillClass: 'border-rose-200/80 bg-rose-50/80 text-rose-800 hover:bg-rose-100/80'
  },
  {
    type: 'lean_bulk',
    label: '💪 干净增肌期',
    badge: '💪 增肌期',
    activeClass: 'bg-emerald-600 text-white border-emerald-600 shadow-sm shadow-emerald-600/20',
    pillClass: 'border-emerald-200/80 bg-emerald-50/80 text-emerald-800 hover:bg-emerald-100/80'
  },
  {
    type: 'maintain',
    label: '🛡️ 维持巩固期',
    badge: '🛡️ 维持期',
    activeClass: 'bg-sky-600 text-white border-sky-600 shadow-sm shadow-sky-600/20',
    pillClass: 'border-sky-200/80 bg-sky-50/80 text-sky-800 hover:bg-sky-100/80'
  }
];

function roundOne(val: number): number {
  return Math.round(val * 10) / 10;
}

export function PhaseTrackerCard({ selectedDate, profile }: PhaseTrackerCardProps) {
  const recentWeights = useLiveQuery(() => weightRepo.listRecent(30), []) ?? [];
  const measurements = useLiveQuery(() => bodyMeasurementRepo.listAllActive(), []) ?? [];

  const trendSeries = useMemo(() => computeWeightTrendSeries(recentWeights), [recentWeights]);
  const latestTrendWeight =
    trendSeries.length > 0 ? trendSeries[trendSeries.length - 1].trendWeightKg : profile.weightKg;
  const weightRate = useMemo(
    () => evaluateWeeklyWeightRate(trendSeries, profile.goalType),
    [trendSeries, profile.goalType]
  );

  const latestMeasurement = measurements.length > 0 ? measurements[measurements.length - 1] : undefined;
  const latestBodyFat = latestMeasurement?.bodyFatPercent;

  const activePhase = profile.activePhase ?? null;

  const [editorOpen, setEditorOpen] = useState(false);
  const [phaseType, setPhaseType] = useState<FitnessPhaseType>('cut');
  const [title, setTitle] = useState('12周腹肌刷脂期');
  const [startDate, setStartDate] = useState(selectedDate);
  const [durationWeeks, setDurationWeeks] = useState('12');
  const [startWeightKg, setStartWeightKg] = useState(String(latestTrendWeight));
  const [targetWeightKg, setTargetWeightKg] = useState(String(roundOne(latestTrendWeight * 0.94)));
  const [startBodyFat, setStartBodyFat] = useState('');
  const [targetBodyFat, setTargetBodyFat] = useState(profile.gender === 'female' ? '18.5' : '12');
  const [syncDailyGoals, setSyncDailyGoals] = useState(true);
  const [saving, setSaving] = useState(false);

  const openCreatorWithPreset = (type: FitnessPhaseType) => {
    const preset = buildDefaultPhasePreset({
      profile,
      type,
      currentDate: selectedDate,
      currentWeightKg: latestTrendWeight,
      currentBodyFatPercent: latestBodyFat
    });
    setPhaseType(preset.type);
    setTitle(preset.title);
    setStartDate(preset.startDate);
    setDurationWeeks(String(preset.durationWeeks));
    setStartWeightKg(String(preset.startWeightKg));
    setTargetWeightKg(String(preset.targetWeightKg));
    setStartBodyFat(preset.startBodyFatPercent !== undefined ? String(preset.startBodyFatPercent) : '');
    setTargetBodyFat(preset.targetBodyFatPercent !== undefined ? String(preset.targetBodyFatPercent) : '');
    setSyncDailyGoals(true);
    setEditorOpen(true);
  };

  const openEditorForActive = () => {
    if (!activePhase) return;
    setPhaseType(activePhase.type);
    setTitle(activePhase.title);
    setStartDate(activePhase.startDate);
    setDurationWeeks(String(activePhase.durationWeeks));
    setStartWeightKg(String(activePhase.startWeightKg));
    setTargetWeightKg(String(activePhase.targetWeightKg));
    setStartBodyFat(
      activePhase.startBodyFatPercent !== undefined ? String(activePhase.startBodyFatPercent) : ''
    );
    setTargetBodyFat(
      activePhase.targetBodyFatPercent !== undefined ? String(activePhase.targetBodyFatPercent) : ''
    );
    setSyncDailyGoals(false);
    setEditorOpen(true);
  };

  const handleSwitchPresetInEditor = (nextType: FitnessPhaseType) => {
    const preset = buildDefaultPhasePreset({
      profile,
      type: nextType,
      currentDate: selectedDate,
      currentWeightKg: latestTrendWeight,
      currentBodyFatPercent: latestBodyFat
    });
    setPhaseType(nextType);
    setTitle(preset.title);
    setDurationWeeks(String(preset.durationWeeks));
    setStartWeightKg(String(preset.startWeightKg));
    setTargetWeightKg(String(preset.targetWeightKg));
    setTargetBodyFat(preset.targetBodyFatPercent !== undefined ? String(preset.targetBodyFatPercent) : '');
    setSyncDailyGoals(true);
  };

  const handleSavePhase = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;

    const safeWeeks = Math.min(52, Math.max(2, Math.round(Number(durationWeeks) || 12)));
    const safeStartW = Math.min(250, Math.max(30, roundOne(Number(startWeightKg) || latestTrendWeight)));
    const safeTargetW = Math.min(250, Math.max(30, roundOne(Number(targetWeightKg) || safeStartW)));
    const parsedStartBf = startBodyFat.trim() ? Number(startBodyFat) : undefined;
    const parsedTargetBf = targetBodyFat.trim() ? Number(targetBodyFat) : undefined;

    const nextPhase: FitnessPhasePlan = {
      type: phaseType,
      title: title.trim() || `${safeWeeks}周${PHASE_TYPE_META[phaseType].label}`,
      startDate: /^\d{4}-\d{2}-\d{2}$/.test(startDate) ? startDate : selectedDate,
      durationWeeks: safeWeeks,
      startWeightKg: safeStartW,
      targetWeightKg: safeTargetW,
      startBodyFatPercent:
        parsedStartBf !== undefined && Number.isFinite(parsedStartBf) && parsedStartBf >= 3 && parsedStartBf <= 60
          ? roundOne(parsedStartBf)
          : undefined,
      targetBodyFatPercent:
        parsedTargetBf !== undefined && Number.isFinite(parsedTargetBf) && parsedTargetBf >= 3 && parsedTargetBf <= 60
          ? roundOne(parsedTargetBf)
          : undefined
    };

    try {
      setSaving(true);
      const mappedGoalType = PHASE_TYPE_META[phaseType].mappedGoalType;
      if (syncDailyGoals) {
        const rec = calculateRecommendedGoals({
          gender: profile.gender,
          age: profile.age,
          heightCm: profile.heightCm,
          weightKg: latestTrendWeight,
          activityLevel: profile.activityLevel,
          goalType: mappedGoalType
        });
        await profileRepo.patch({
          activePhase: nextPhase,
          goalType: mappedGoalType,
          targetCalories: rec.targetCalories,
          targetProteinG: rec.targetProteinG,
          targetCarbsG: rec.targetCarbsG,
          targetFatG: rec.targetFatG
        });
      } else {
        await profileRepo.patch({
          activePhase: nextPhase,
          goalType: mappedGoalType
        });
      }
      setEditorOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleEndPhase = async () => {
    await profileRepo.patch({ activePhase: null });
    setEditorOpen(false);
  };

  const handleQuickTransitionToMaintain = async () => {
    const preset = buildDefaultPhasePreset({
      profile,
      type: 'maintain',
      currentDate: selectedDate,
      currentWeightKg: latestTrendWeight,
      currentBodyFatPercent: latestBodyFat
    });
    const rec = calculateRecommendedGoals({
      gender: profile.gender,
      age: profile.age,
      heightCm: profile.heightCm,
      weightKg: latestTrendWeight,
      activityLevel: profile.activityLevel,
      goalType: 'maintain'
    });
    await profileRepo.patch({
      activePhase: preset,
      goalType: 'maintain',
      targetCalories: rec.targetCalories,
      targetProteinG: rec.targetProteinG,
      targetCarbsG: rec.targetCarbsG,
      targetFatG: rec.targetFatG
    });
  };

  const progress = useMemo(() => {
    if (!activePhase) return null;
    return evaluatePhaseProgress({
      phase: activePhase,
      currentDate: selectedDate,
      currentTrendWeightKg: latestTrendWeight,
      currentBodyFatPercent: latestBodyFat,
      weeklyChangeKg: weightRate?.weeklyChangeKg ?? null,
      gender: profile.gender
    });
  }, [activePhase, selectedDate, latestTrendWeight, latestBodyFat, weightRate, profile.gender]);

  if (editorOpen) {
    const previewGoals = calculateRecommendedGoals({
      gender: profile.gender,
      age: profile.age,
      heightCm: profile.heightCm,
      weightKg: latestTrendWeight,
      activityLevel: profile.activityLevel,
      goalType: PHASE_TYPE_META[phaseType].mappedGoalType
    });

    return (
      <section className="rounded-2xl bg-white border border-emerald-200/90 shadow-sm p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <CalendarRange className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-slate-900">
                {activePhase ? '调整多月阶段周期计划' : '开启多月阶段周期计划'}
              </h2>
              <p className="text-[11px] text-slate-500">
                完全离线可用 · 支持 8~24 周长期追踪增肌、腹肌刷脂与代谢维持巩固
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setEditorOpen(false)}
            aria-label="关闭周期设置"
            className="flex h-8 w-8 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 3 Phase Type Tabs */}
        <div className="grid grid-cols-3 gap-2">
          {PHASE_TYPE_OPTIONS.map((opt) => {
            const active = phaseType === opt.type;
            return (
              <button
                key={opt.type}
                type="button"
                onClick={() => handleSwitchPresetInEditor(opt.type)}
                className={`rounded-xl border px-2.5 py-2 text-xs font-semibold transition cursor-pointer ${
                  active
                    ? opt.activeClass
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <p className="rounded-xl bg-slate-50 border border-slate-200/70 px-3 py-2 text-xs text-slate-600">
          {PHASE_TYPE_META[phaseType].description}
        </p>

        <form onSubmit={handleSavePhase} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="space-y-1 sm:col-span-1">
              <label className="block text-xs font-medium text-slate-600">周期名称</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm font-medium text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-600">开始日期</label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm text-slate-900 tabular-nums focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-600">计划时长 (周)</label>
              <input
                type="number"
                min={2}
                max={52}
                step={1}
                value={durationWeeks}
                onChange={(e) => setDurationWeeks(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm font-semibold text-slate-900 tabular-nums focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-600">起始体重 (kg)</label>
              <input
                type="number"
                step="0.1"
                min={30}
                max={250}
                value={startWeightKg}
                onChange={(e) => setStartWeightKg(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm font-semibold text-slate-900 tabular-nums focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-600">目标体重 (kg)</label>
              <input
                type="number"
                step="0.1"
                min={30}
                max={250}
                value={targetWeightKg}
                onChange={(e) => setTargetWeightKg(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm font-semibold text-emerald-700 tabular-nums focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-600">起始体脂% (可选)</label>
              <input
                type="number"
                step="0.1"
                min={4}
                max={55}
                placeholder={latestBodyFat ? String(latestBodyFat) : '如 18'}
                value={startBodyFat}
                onChange={(e) => setStartBodyFat(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm text-slate-900 tabular-nums focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-600">
                目标体脂% {profile.gender === 'female' ? '(马甲线~18.5)' : '(腹肌线~12)'}
              </label>
              <input
                type="number"
                step="0.1"
                min={4}
                max={55}
                placeholder={profile.gender === 'female' ? '18.5' : '12'}
                value={targetBodyFat}
                onChange={(e) => setTargetBodyFat(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm text-slate-900 tabular-nums focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>
          </div>

          <label className="flex items-start gap-2.5 rounded-xl border border-emerald-200/70 bg-emerald-50/50 px-3 py-2.5 text-xs text-slate-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={syncDailyGoals}
              onChange={(e) => setSyncDailyGoals(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-emerald-600 shrink-0"
            />
            <span>
              <strong className="text-emerald-900">
                同步切换每日热量与三大营养素目标
              </strong>
              <span className="block text-[11px] text-slate-500 mt-0.5 tabular-nums">
                将自动更新为：{previewGoals.targetCalories} kcal（蛋 {previewGoals.targetProteinG}g · 碳{' '}
                {previewGoals.targetCarbsG}g · 脂 {previewGoals.targetFatG}g）
              </span>
            </span>
          </label>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            {activePhase && (
              <button
                type="button"
                onClick={() => void handleEndPhase()}
                className="mr-auto rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 px-3 py-2 text-xs font-semibold text-rose-700 transition cursor-pointer"
              >
                结束当前周期
              </button>
            )}
            <button
              type="button"
              onClick={() => setEditorOpen(false)}
              className="rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-600 transition cursor-pointer"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 px-4 py-2 text-xs font-semibold text-white shadow-sm shadow-emerald-600/20 transition cursor-pointer"
            >
              <Check className="h-3.5 w-3.5" />
              {saving ? '保存中...' : '保存并开启周期'}
            </button>
          </div>
        </form>
      </section>
    );
  }

  // State A: No Active Phase -> Compact 1-line non-intrusive launcher
  if (!activePhase || !progress) {
    return (
      <section className="rounded-2xl bg-white border border-slate-200/70 shadow-sm px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 shrink-0">
            <Flag className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-semibold text-slate-900">
              多月阶段周期管家
            </div>
            <p className="text-[11px] text-slate-500 truncate">
              设定 8~24 周「腹肌刷脂 / 干净增肌 / 维持巩固」周期，自动追踪周次进度与预计达标时间
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {PHASE_TYPE_OPTIONS.map((opt) => (
            <button
              key={opt.type}
              type="button"
              onClick={() => openCreatorWithPreset(opt.type)}
              className={`rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer whitespace-nowrap ${opt.pillClass}`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </section>
    );
  }

  // State B: Active Phase Progress Card
  const meta = PHASE_TYPE_META[activePhase.type];
  const theme =
    activePhase.type === 'cut'
      ? {
          border: 'border-rose-200/80',
          badgeBg: 'bg-rose-50 text-rose-700 border-rose-200/80',
          bar: 'bg-gradient-to-r from-rose-500 to-amber-500',
          icon: <TrendingDown className="h-4 w-4 text-rose-600" />
        }
      : activePhase.type === 'lean_bulk'
        ? {
            border: 'border-emerald-200/80',
            badgeBg: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
            bar: 'bg-gradient-to-r from-emerald-500 to-teal-500',
            icon: <TrendingUp className="h-4 w-4 text-emerald-600" />
          }
        : {
            border: 'border-sky-200/80',
            badgeBg: 'bg-sky-50 text-sky-700 border-sky-200/80',
            bar: 'bg-gradient-to-r from-sky-500 to-cyan-500',
            icon: <ShieldCheck className="h-4 w-4 text-sky-600" />
          };

  const etaLabel =
    activePhase.type === 'maintain'
      ? progress.isWithinMaintainBand
        ? '体重稳守维持带 (±1.2kg)'
        : '体重略偏离维持带，注意校准热量'
      : progress.etaWeeks !== null
        ? progress.etaWeeks === 0
          ? '🎉 已触及目标体重'
          : `按当前趋势约 ${progress.etaWeeks} 周达标`
        : `计划剩余 ${progress.remainingWeeks} 周`;

  return (
    <section className={`rounded-2xl bg-white border ${theme.border} shadow-sm p-4 space-y-3`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold tabular-nums ${theme.badgeBg}`}
          >
            {meta.shortBadge} · 第 {progress.currentWeek} / {activePhase.durationWeeks} 周
          </span>
          <h2 className="text-sm sm:text-base font-bold text-slate-900 truncate">
            {activePhase.title}
          </h2>
          <span className="text-[11px] text-slate-400 tabular-nums">
            {activePhase.startDate} → {progress.plannedEndDate}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={openEditorForActive}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 transition cursor-pointer"
          >
            <Edit3 className="h-3.5 w-3.5" />
            调整
          </button>
          <button
            type="button"
            onClick={() => void handleEndPhase()}
            className="rounded-lg px-2 py-1 text-xs font-medium text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition cursor-pointer"
          >
            结束
          </button>
        </div>
      </div>

      {/* Trajectory & Progress Bar */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-700">
            <span className="inline-flex items-center gap-1 font-medium">
              {theme.icon}
              <span>
                起始 <strong>{activePhase.startWeightKg}kg</strong> → 当前趋势{' '}
                <strong className="text-slate-900">{latestTrendWeight}kg</strong> → 目标{' '}
                <strong className="text-emerald-700">{activePhase.targetWeightKg}kg</strong>
              </span>
            </span>
            {activePhase.targetBodyFatPercent !== undefined && (
              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                体脂目标 {activePhase.targetBodyFatPercent}%
                {latestBodyFat !== undefined ? `（当前 ${latestBodyFat}%）` : ''}
              </span>
            )}
          </div>

          <span className="font-semibold text-slate-700">
            目标达成 {progress.goalProgressPercent}% ·{' '}
            <span className="text-slate-500 font-medium">{etaLabel}</span>
          </span>
        </div>

        <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className={`h-full rounded-full transition-all duration-300 ${theme.bar}`}
            style={{ width: `${Math.max(4, progress.goalProgressPercent)}%` }}
          />
        </div>
      </div>

      {/* Scientific Phase Transition Banner */}
      {progress.transitionTip && (
        <div className="rounded-xl border border-amber-200/90 bg-amber-50/80 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-start gap-2 text-xs text-amber-900 leading-relaxed">
            <Sparkles className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
            <span>{progress.transitionTip}</span>
          </div>
          {progress.shouldTransitionToMaintain && activePhase.type !== 'maintain' && (
            <button
              type="button"
              onClick={() => void handleQuickTransitionToMaintain()}
              className="shrink-0 rounded-xl bg-amber-600 hover:bg-amber-700 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition cursor-pointer whitespace-nowrap"
            >
              一键转入 3 周维持巩固期
            </button>
          )}
        </div>
      )}
    </section>
  );
}
