import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  BatteryCharging,
  Check,
  Coffee,
  Flame,
  Minus,
  Moon,
  Pill,
  Plus,
  RotateCcw,
  Sparkles,
  X
} from 'lucide-react';
import { dailyStatusRepo, profileRepo, weightRepo } from '../../db/database';
import {
  computeWeightTrendSeries,
  evaluateWeeklyWeightRate
} from '../../domain/adaptiveTdee';
import { evaluateRecoveryAndRefeed } from '../../domain/recoveryCoach';
import {
  DEFAULT_CUSTOM_SUPPLEMENTS,
  calculateCaffeineGuidance,
  calculateCreatineSaturation
} from '../../domain/supplements';
import type { RecoveryReadiness, UserProfile } from '../../types/models';
import { shiftDateStr } from '../../utils/date';

export interface RecoveryAndSupplementsPanelProps {
  selectedDate: string;
  profile: UserProfile;
}

const SLEEP_QUICK_PRESETS = [5.5, 6.5, 7.5, 8.5] as const;

const READINESS_OPTIONS: Array<{
  id: RecoveryReadiness;
  label: string;
  activeClass: string;
}> = [
  {
    id: 'fresh',
    label: '🔋 满血',
    activeClass: 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
  },
  {
    id: 'normal',
    label: '🙂 正常',
    activeClass: 'bg-slate-900 text-white border-slate-900 shadow-sm'
  },
  {
    id: 'fatigued',
    label: '😮‍💨 疲劳',
    activeClass: 'bg-amber-600 text-white border-amber-600 shadow-sm'
  }
];

export function RecoveryAndSupplementsPanel({
  selectedDate,
  profile
}: RecoveryAndSupplementsPanelProps) {
  const [newSuppName, setNewSuppName] = useState('');
  const [refeedAppliedNotice, setRefeedAppliedNotice] = useState(false);

  const startDate28 = useMemo(() => shiftDateStr(selectedDate, -27), [selectedDate]);

  const todayStatus = useLiveQuery(
    () => dailyStatusRepo.getByDate(selectedDate),
    [selectedDate]
  );
  const recentStatuses =
    useLiveQuery(
      () => dailyStatusRepo.listRange(startDate28, selectedDate),
      [startDate28, selectedDate]
    ) ?? [];
  const recentWeights = useLiveQuery(() => weightRepo.listRecent(21), []) ?? [];

  const weeklyWeightRatePercent = useMemo(() => {
    const series = computeWeightTrendSeries(recentWeights);
    return evaluateWeeklyWeightRate(series, profile.goalType)?.weeklyRatePercent ?? null;
  }, [recentWeights, profile.goalType]);

  const recovery = useMemo(
    () =>
      evaluateRecoveryAndRefeed({
        profile,
        todayStatus,
        recentStatuses,
        weeklyWeightRatePercent
      }),
    [profile, todayStatus, recentStatuses, weeklyWeightRatePercent]
  );

  const supplementsEnabled = Boolean(profile.enableSupplements);
  const customStack =
    profile.customSupplements && profile.customSupplements.length > 0
      ? profile.customSupplements
      : DEFAULT_CUSTOM_SUPPLEMENTS;
  const checkedSupplements = todayStatus?.checkedSupplements ?? [];
  const caffeineMg = todayStatus?.caffeineMg ?? 0;

  const creatineStatus = useMemo(
    () => calculateCreatineSaturation(recentStatuses, selectedDate),
    [recentStatuses, selectedDate]
  );
  const caffeineGuide = useMemo(
    () => calculateCaffeineGuidance(profile.weightKg),
    [profile.weightKg]
  );

  const handleSetSleep = async (hours: number) => {
    const clamped = Math.min(14, Math.max(2, Math.round(hours * 2) / 2));
    await dailyStatusRepo.patchByDate(selectedDate, { sleepHours: clamped });
  };

  const handleSetReadiness = async (readiness: RecoveryReadiness) => {
    await dailyStatusRepo.patchByDate(selectedDate, { readiness });
  };

  const handleApplyRefeed = async () => {
    if (!profile.enableCarbCycle) {
      await profileRepo.patch({ enableCarbCycle: true });
    }
    await dailyStatusRepo.setCarbDayType(selectedDate, 'high');
    setRefeedAppliedNotice(true);
    window.setTimeout(() => setRefeedAppliedNotice(false), 2600);
  };

  const handleToggleSupplementsEnabled = async (enabled: boolean) => {
    await profileRepo.patch({
      enableSupplements: enabled,
      customSupplements:
        profile.customSupplements && profile.customSupplements.length > 0
          ? profile.customSupplements
          : DEFAULT_CUSTOM_SUPPLEMENTS
    });
  };

  const handleToggleCreatine = async () => {
    await dailyStatusRepo.patchByDate(selectedDate, {
      creatineTaken: !todayStatus?.creatineTaken
    });
  };

  const handleAddCaffeine = async (deltaMg: number) => {
    const next = Math.max(0, Math.round(caffeineMg + deltaMg));
    await dailyStatusRepo.patchByDate(selectedDate, { caffeineMg: next });
  };

  const handleToggleCustomSupplement = async (name: string) => {
    const set = new Set(checkedSupplements);
    if (set.has(name)) {
      set.delete(name);
    } else {
      set.add(name);
    }
    await dailyStatusRepo.patchByDate(selectedDate, {
      checkedSupplements: Array.from(set)
    });
  };

  const handleAddCustomSupplementItem = async () => {
    const trimmed = newSuppName.trim();
    if (!trimmed) return;
    if (!customStack.includes(trimmed)) {
      await profileRepo.patch({
        customSupplements: [...customStack, trimmed]
      });
    }
    setNewSuppName('');
  };

  const handleRemoveCustomSupplementItem = async (name: string) => {
    const nextStack = customStack.filter((item) => item !== name);
    await profileRepo.patch({
      customSupplements: nextStack
    });
  };

  const currentSleep = todayStatus?.sleepHours;
  const currentReadiness = todayStatus?.readiness;
  const isCaffeineOverCeiling = caffeineMg > caffeineGuide.ceilingMg;

  return (
    <section className="rounded-2xl bg-white border border-slate-200/70 shadow-sm p-4 space-y-3.5">
      {/* Header Row: Sleep & Recovery Title + Opt-in Supplement Cabin Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 shrink-0">
            <Moon className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-slate-900">睡眠恢复 & 自调节</h2>
            <p className="text-[11px] text-slate-500">
              {currentSleep !== undefined
                ? `昨晚睡眠 ${currentSleep.toFixed(1)}h · 保障瘦体重与训练表现`
                : '1 秒打卡昨晚睡眠与精力，自动预警缺觉掉肌或碳水回填'}
            </p>
          </div>
        </div>

        {!supplementsEnabled && (
          <button
            type="button"
            onClick={() => void handleToggleSupplementsEnabled(true)}
            className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50/90 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 px-2.5 py-1 text-[11px] font-medium text-slate-600 transition cursor-pointer shrink-0"
          >
            <Pill className="h-3 w-3" />
            <span>进阶：开启循证补剂打卡</span>
          </button>
        )}
      </div>

      {/* Sleep Quick Picker + Readiness Pills */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center">
        <div className="md:col-span-7 flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-medium text-slate-600 mr-0.5">睡眠：</span>
          {SLEEP_QUICK_PRESETS.map((hrs) => {
            const active = currentSleep === hrs;
            return (
              <button
                key={hrs}
                type="button"
                onClick={() => void handleSetSleep(hrs)}
                className={`rounded-lg border px-2.5 py-1 text-xs font-semibold tabular-nums transition cursor-pointer ${
                  active
                    ? hrs < 6.5
                      ? 'bg-rose-600 text-white border-rose-600 shadow-sm'
                      : 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {hrs}h
              </button>
            );
          })}
          {currentSleep !== undefined && (
            <div className="inline-flex items-center gap-1 ml-1">
              <button
                type="button"
                aria-label="减少0.5小时睡眠"
                onClick={() => void handleSetSleep(currentSleep - 0.5)}
                className="flex h-6 w-6 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <Minus className="h-3 w-3" />
              </button>
              <button
                type="button"
                aria-label="增加0.5小时睡眠"
                onClick={() => void handleSetSleep(currentSleep + 0.5)}
                className="flex h-6 w-6 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <Plus className="h-3 w-3" />
              </button>
            </div>
          )}
        </div>

        <div className="md:col-span-5 flex flex-wrap items-center md:justify-end gap-1.5">
          <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600">
            <BatteryCharging className="h-3.5 w-3.5 text-slate-400" />
            体感：
          </span>
          {READINESS_OPTIONS.map((opt) => {
            const active = currentReadiness === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                onClick={() => void handleSetReadiness(opt.id)}
                className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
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
      </div>

      {/* Sleep Muscle-Loss Alert Banner */}
      {recovery.sleepAlert && (
        <div className="rounded-xl border border-rose-200/90 bg-rose-50/80 px-3 py-2 text-[11px] sm:text-xs font-medium text-rose-800 leading-relaxed">
          {recovery.sleepAlert}
        </div>
      )}

      {/* Scientific Refeed Suggestion Banner */}
      {recovery.suggestRefeed && recovery.refeedReason && (
        <div className="rounded-xl border border-amber-200/90 bg-amber-50/80 px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <p className="text-[11px] sm:text-xs font-medium text-amber-900 leading-relaxed">
            🔥 {recovery.refeedReason}
          </p>
          <button
            type="button"
            onClick={() => void handleApplyRefeed()}
            className="shrink-0 inline-flex items-center justify-center gap-1 rounded-lg bg-amber-500 hover:bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition cursor-pointer"
          >
            <Flame className="h-3.5 w-3.5" />
            一键切为高碳回填日
          </button>
        </div>
      )}

      {refeedAppliedNotice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
          ✅ 已开启今日「高碳回填日 Refeed」，碳水与储糖补水目标已联动上调！
        </div>
      )}

      {/* Opt-In ISSN Level-A Evidence-Based Supplement Cabin */}
      {supplementsEnabled && (
        <div className="mt-1 border-t border-slate-100 pt-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800">
              <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
              <span>ISSN A级循证补剂打卡舱</span>
            </div>
            <button
              type="button"
              onClick={() => void handleToggleSupplementsEnabled(false)}
              className="rounded-lg px-2 py-0.5 text-[11px] font-medium text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition cursor-pointer"
            >
              关闭补剂舱
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
            {/* 1. Creatine Monohydrate 5g Saturation Tracker */}
            <div className="rounded-xl border border-indigo-200/70 bg-indigo-50/40 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-slate-900">一水肌酸 5g</div>
                  <div className="text-[11px] text-indigo-700 font-medium tabular-nums">
                    肌肉饱和度 {creatineStatus.saturationPercent}% · 近28天已服{' '}
                    {creatineStatus.takenDaysLast28} 天
                    {creatineStatus.streakDays > 1 ? ` (连打 ${creatineStatus.streakDays} 天)` : ''}
                  </div>
                </div>
                <button
                  type="button"
                  aria-pressed={creatineStatus.takenToday}
                  onClick={() => void handleToggleCreatine()}
                  className={`shrink-0 inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                    creatineStatus.takenToday
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'bg-white border border-indigo-200 text-indigo-700 hover:bg-indigo-50'
                  }`}
                >
                  <Check className="h-3.5 w-3.5" />
                  {creatineStatus.takenToday ? '今日已服' : '打卡 5g'}
                </button>
              </div>

              <div className="h-1.5 w-full overflow-hidden rounded-full bg-indigo-100">
                <div
                  className="h-full rounded-full bg-indigo-600 transition-all duration-300"
                  style={{ width: `${creatineStatus.saturationPercent}%` }}
                />
              </div>

              <p className="text-[11px] text-slate-600 leading-relaxed">
                {creatineStatus.phaseTip}
              </p>
            </div>

            {/* 2. Pre-Workout Caffeine 3~6 mg/kg Calculator & Sleep Cutoff */}
            <div className="rounded-xl border border-amber-200/70 bg-amber-50/40 p-3 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="inline-flex items-center gap-1 text-xs font-bold text-slate-900">
                    <Coffee className="h-3.5 w-3.5 text-amber-700" />
                    <span>练前咖啡因（3~6 mg/kg）</span>
                  </div>
                  <div className="text-[11px] text-amber-900/90 font-medium tabular-nums">
                    按 {caffeineGuide.weightKg}kg 推荐：{caffeineGuide.minMg}~{caffeineGuide.maxMg}mg
                    （≈ {caffeineGuide.americanoCupsRange}）
                  </div>
                </div>

                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-bold tabular-nums ${
                    isCaffeineOverCeiling
                      ? 'bg-rose-100 text-rose-700'
                      : caffeineMg > 0
                        ? 'bg-amber-100 text-amber-900'
                        : 'bg-white text-slate-500 border border-slate-200'
                  }`}
                >
                  今日 {caffeineMg} mg
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleAddCaffeine(150)}
                  className="rounded-lg border border-amber-200 bg-white hover:bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-900 transition cursor-pointer tabular-nums"
                >
                  +150mg 冰美式
                </button>
                <button
                  type="button"
                  onClick={() => void handleAddCaffeine(200)}
                  className="rounded-lg border border-amber-200 bg-white hover:bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-900 transition cursor-pointer tabular-nums"
                >
                  +200mg 氮泵
                </button>
                {caffeineMg > 0 && (
                  <button
                    type="button"
                    onClick={() => void dailyStatusRepo.patchByDate(selectedDate, { caffeineMg: 0 })}
                    className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-500 transition cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" />
                    清零
                  </button>
                )}
              </div>

              {isCaffeineOverCeiling ? (
                <p className="text-[11px] font-medium text-rose-700 leading-relaxed">
                  ⚠️ 今日已超过 9mg/kg 安全上限（{caffeineGuide.ceilingMg}mg），高剂量不会额外增力反而易心慌失眠
                </p>
              ) : caffeineGuide.sleepCutoffNote ? (
                <p className="text-[11px] font-medium text-amber-900 leading-relaxed">
                  {caffeineGuide.sleepCutoffNote}
                </p>
              ) : (
                <p className="text-[11px] text-slate-600 leading-relaxed">
                  练前 45~60 分钟摄入效果最佳；建议 16:00 后控咖啡因，避免半衰期影响夜间深睡
                </p>
              )}
            </div>
          </div>

          {/* 3. Custom Daily Supplement Checklist Pills */}
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            {customStack.map((name) => {
              const checked = checkedSupplements.includes(name);
              return (
                <div
                  key={name}
                  className={`inline-flex items-center rounded-full border text-xs font-medium transition ${
                    checked
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                      : 'border-slate-200 bg-slate-50 text-slate-700'
                  }`}
                >
                  <button
                    type="button"
                    aria-pressed={checked}
                    onClick={() => void handleToggleCustomSupplement(name)}
                    className="inline-flex items-center gap-1 pl-2.5 pr-1.5 py-1 cursor-pointer"
                  >
                    <Check
                      className={`h-3 w-3 ${checked ? 'text-emerald-600' : 'text-slate-300'}`}
                    />
                    <span>{name}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleRemoveCustomSupplementItem(name)}
                    aria-label={`移除补剂 ${name}`}
                    className="pr-2 pl-0.5 py-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              );
            })}

            <div className="inline-flex items-center gap-1 ml-auto">
              <input
                type="text"
                value={newSuppName}
                onChange={(e) => setNewSuppName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleAddCustomSupplementItem();
                  }
                }}
                placeholder="自定义补剂（如瓜氨酸）"
                className="w-36 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] text-slate-800 placeholder:text-slate-400 focus:border-indigo-400 focus:bg-white focus:outline-none"
              />
              <button
                type="button"
                onClick={() => void handleAddCustomSupplementItem()}
                disabled={!newSuppName.trim()}
                className="rounded-full bg-slate-100 hover:bg-indigo-100 hover:text-indigo-700 disabled:opacity-40 px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition cursor-pointer"
              >
                + 添加
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
