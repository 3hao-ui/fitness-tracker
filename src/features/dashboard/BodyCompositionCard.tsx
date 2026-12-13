import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Lock,
  Ruler,
  Trash2,
  Upload
} from 'lucide-react';
import { compressPhysiquePhotoFile } from '../../ai/imageCompressor';
import { bodyMeasurementRepo } from '../../db/database';
import {
  calculateFfmiMetrics,
  calculateUsNavyBodyFatPercent,
  evaluateRecompComparison
} from '../../domain/bodyComposition';
import type { BodyMeasurementLog, PhysiquePose, UserProfile } from '../../types/models';
import { formatShortDate } from '../../utils/date';
import { PhysiqueAiAssessorPanel } from './PhysiqueAiAssessorPanel';

export interface BodyCompositionCardProps {
  selectedDate: string;
  profile: UserProfile;
  onOpenSettings?: () => void;
}

type BodyCompSubTab = 'measurements' | 'photos';

const POSE_OPTIONS: Array<{ id: PhysiquePose; label: string; hint: string }> = [
  { id: 'front', label: '正面 Front', hint: '自然放松或正展双肱二' },
  { id: 'side', label: '侧面 Side', hint: '侧展胸/看腰腹厚度' },
  { id: 'back', label: '背面 Back', hint: '后展背阔肌与下背线条' }
];

function parseOptionalPositive(raw: string): number | undefined {
  const num = Number(raw);
  if (!raw.trim() || !Number.isFinite(num) || num <= 0) return undefined;
  return Math.round(num * 10) / 10;
}

export function BodyCompositionCard({
  selectedDate,
  profile,
  onOpenSettings
}: BodyCompositionCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [subTab, setSubTab] = useState<BodyCompSubTab>('measurements');

  // Form inputs for selectedDate
  const [weightInput, setWeightInput] = useState(String(profile.weightKg));
  const [waistInput, setWaistInput] = useState('');
  const [neckInput, setNeckInput] = useState('');
  const [hipInput, setHipInput] = useState('');
  const [chestInput, setChestInput] = useState('');
  const [armInput, setArmInput] = useState('');
  const [thighInput, setThighInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [formNotice, setFormNotice] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  // Local photo comparator state
  const [uploadingPose, setUploadingPose] = useState<PhysiquePose | null>(null);
  const [comparePose, setComparePose] = useState<PhysiquePose>('front');
  const [leftCompareDate, setLeftCompareDate] = useState<string>('');
  const [rightCompareDate, setRightCompareDate] = useState<string>('');

  const allMeasurements =
    useLiveQuery(() => bodyMeasurementRepo.listAllActive(), []) ?? [];
  const todayMeasurement = useLiveQuery(
    () => bodyMeasurementRepo.getByDate(selectedDate),
    [selectedDate]
  );

  const latestMeasurement =
    allMeasurements.length > 0 ? allMeasurements[allMeasurements.length - 1] : undefined;

  // Hydrate inputs when date changes or existing record for selectedDate loads
  useEffect(() => {
    if (todayMeasurement) {
      setWeightInput(String(todayMeasurement.weightKg ?? profile.weightKg));
      setWaistInput(todayMeasurement.waistCm > 0 ? String(todayMeasurement.waistCm) : '');
      setNeckInput(todayMeasurement.neckCm > 0 ? String(todayMeasurement.neckCm) : '');
      setHipInput(todayMeasurement.hipCm ? String(todayMeasurement.hipCm) : '');
      setChestInput(todayMeasurement.chestCm ? String(todayMeasurement.chestCm) : '');
      setArmInput(todayMeasurement.armCm ? String(todayMeasurement.armCm) : '');
      setThighInput(todayMeasurement.thighCm ? String(todayMeasurement.thighCm) : '');
    } else {
      setWeightInput(String(profile.weightKg));
      setWaistInput(latestMeasurement?.waistCm ? String(latestMeasurement.waistCm) : '');
      setNeckInput(latestMeasurement?.neckCm ? String(latestMeasurement.neckCm) : '');
      setHipInput(latestMeasurement?.hipCm ? String(latestMeasurement.hipCm) : '');
      setChestInput('');
      setArmInput('');
      setThighInput('');
    }
    setFormError(null);
  }, [selectedDate, todayMeasurement?.id, profile.weightKg]);

  const parsedWeight = parseOptionalPositive(weightInput) ?? profile.weightKg;
  const parsedWaist = parseOptionalPositive(waistInput) ?? 0;
  const parsedNeck = parseOptionalPositive(neckInput) ?? 0;
  const parsedHip = parseOptionalPositive(hipInput);

  const liveBodyFatPercent = useMemo(
    () =>
      calculateUsNavyBodyFatPercent({
        gender: profile.gender,
        heightCm: profile.heightCm,
        waistCm: parsedWaist,
        neckCm: parsedNeck,
        hipCm: parsedHip
      }),
    [profile.gender, profile.heightCm, parsedWaist, parsedNeck, parsedHip]
  );

  const liveFfmi = useMemo(
    () =>
      liveBodyFatPercent !== null
        ? calculateFfmiMetrics({
            gender: profile.gender,
            heightCm: profile.heightCm,
            weightKg: parsedWeight,
            bodyFatPercent: liveBodyFatPercent
          })
        : null,
    [profile.gender, profile.heightCm, parsedWeight, liveBodyFatPercent]
  );

  const recompSignal = useMemo(() => {
    const validTape = allMeasurements.filter((m) => m.waistCm > 0);
    if (validTape.length < 2) return null;
    return evaluateRecompComparison(validTape[0], validTape[validTape.length - 1]);
  }, [allMeasurements]);

  const datesWithPhotosForPose = useMemo(
    () =>
      allMeasurements.filter((m) => Boolean(m.localPhotos?.[comparePose])),
    [allMeasurements, comparePose]
  );

  const resolvedLeftDate =
    leftCompareDate && datesWithPhotosForPose.some((m) => m.date === leftCompareDate)
      ? leftCompareDate
      : (datesWithPhotosForPose[0]?.date ?? '');

  const resolvedRightDate =
    rightCompareDate && datesWithPhotosForPose.some((m) => m.date === rightCompareDate)
      ? rightCompareDate
      : (datesWithPhotosForPose[datesWithPhotosForPose.length - 1]?.date ?? '');

  const leftEntry: BodyMeasurementLog | undefined = datesWithPhotosForPose.find(
    (m) => m.date === resolvedLeftDate
  );
  const rightEntry: BodyMeasurementLog | undefined = datesWithPhotosForPose.find(
    (m) => m.date === resolvedRightDate
  );

  const totalPhotoDatesCount = useMemo(
    () =>
      allMeasurements.filter(
        (m) => m.localPhotos && Object.keys(m.localPhotos).length > 0
      ).length,
    [allMeasurements]
  );

  const latestPhotoEntry = useMemo(() => {
    const withPhotos = allMeasurements.filter(
      (m) => m.localPhotos && Object.keys(m.localPhotos).length > 0
    );
    return withPhotos.length > 0 ? withPhotos[withPhotos.length - 1] : undefined;
  }, [allMeasurements]);

  const handleSaveMeasurements = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;

    if (parsedWaist <= 0 || parsedNeck <= 0) {
      setFormError('请填写有效的晨起空腹腰围和颈围（cm）以计算美国海军体脂率');
      return;
    }
    if (profile.gender === 'female' && (!parsedHip || parsedHip <= 0)) {
      setFormError('女性美国海军体脂率公式需要填写臀围（cm）');
      return;
    }
    if (liveBodyFatPercent === null) {
      setFormError('围度输入超出公式有效范围，请检查腰围应大于颈围（cm）');
      return;
    }

    try {
      setSaving(true);
      setFormError(null);
      await bodyMeasurementRepo.upsertByDate(selectedDate, {
        weightKg: parsedWeight,
        waistCm: parsedWaist,
        neckCm: parsedNeck,
        hipCm: parsedHip,
        chestCm: parseOptionalPositive(chestInput),
        armCm: parseOptionalPositive(armInput),
        thighCm: parseOptionalPositive(thighInput),
        bodyFatPercent: liveBodyFatPercent,
        leanMassKg: liveFfmi?.leanMassKg,
        ffmi: liveFfmi?.ffmi,
        normalizedFfmi: liveFfmi?.normalizedFfmi
      });
      setFormNotice(
        `已保存 ${selectedDate} 体态围度（海军体脂 ${liveBodyFatPercent}% · 标化 FFMI ${liveFfmi?.normalizedFfmi ?? '-'}）`
      );
      window.setTimeout(() => setFormNotice(null), 3000);
    } finally {
      setSaving(false);
    }
  };

  const handlePhotoUpload = async (
    pose: PhysiquePose,
    event: ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    try {
      setUploadingPose(pose);
      setFormError(null);
      const compressedDataUrl = await compressPhysiquePhotoFile(file);
      await bodyMeasurementRepo.upsertByDate(selectedDate, {
        weightKg: todayMeasurement?.weightKg ?? parsedWeight,
        waistCm: todayMeasurement?.waistCm ?? parsedWaist,
        neckCm: todayMeasurement?.neckCm ?? parsedNeck,
        hipCm: todayMeasurement?.hipCm ?? parsedHip,
        chestCm: todayMeasurement?.chestCm ?? parseOptionalPositive(chestInput),
        armCm: todayMeasurement?.armCm ?? parseOptionalPositive(armInput),
        thighCm: todayMeasurement?.thighCm ?? parseOptionalPositive(thighInput),
        bodyFatPercent: todayMeasurement?.bodyFatPercent ?? liveBodyFatPercent ?? undefined,
        leanMassKg: todayMeasurement?.leanMassKg ?? liveFfmi?.leanMassKg,
        ffmi: todayMeasurement?.ffmi ?? liveFfmi?.ffmi,
        normalizedFfmi: todayMeasurement?.normalizedFfmi ?? liveFfmi?.normalizedFfmi,
        localPhotos: { [pose]: compressedDataUrl }
      });
      setComparePose(pose);
      setFormNotice(`已加密压缩保存 ${selectedDate} ${pose.toUpperCase()} 纯本地形体照`);
      window.setTimeout(() => setFormNotice(null), 2600);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : '形体照片压缩保存失败，请重试');
    } finally {
      setUploadingPose(null);
    }
  };

  return (
    <section className="rounded-2xl bg-white border border-slate-200/70 shadow-sm p-4 sm:p-5 space-y-4">
      {/* Compact 1-Line Collapsible Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-teal-50 text-teal-600 shrink-0">
            <Ruler className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <h2 className="text-sm sm:text-base font-semibold text-slate-900">
                体态围度 · 海军体脂率 / FFMI & 本地对比照
              </h2>
              {totalPhotoDatesCount > 0 && (
                <span className="rounded-full bg-teal-50 border border-teal-200/70 px-2 py-0.5 text-[10px] font-semibold text-teal-700 tabular-nums">
                  {totalPhotoDatesCount} 天本地对比照
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 truncate tabular-nums">
              {latestMeasurement && latestMeasurement.waistCm > 0
                ? `最近 (${formatShortDate(latestMeasurement.date)})：腰围 ${latestMeasurement.waistCm}cm${
                    latestMeasurement.bodyFatPercent !== undefined
                      ? ` · 海军体脂 ${latestMeasurement.bodyFatPercent}%`
                      : ''
                  }${
                    latestMeasurement.normalizedFfmi !== undefined
                      ? ` · FFMI ${latestMeasurement.normalizedFfmi}`
                      : ''
                  }`
                : '每 2~4 周用软尺记录腰颈围，追踪真实减脂重组与自然肌肉潜力（纯本地隐私相册）'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="shrink-0 inline-flex items-center gap-1 rounded-xl border border-teal-200 bg-teal-50/70 hover:bg-teal-100 px-3 py-1.5 text-xs font-semibold text-teal-800 transition cursor-pointer"
        >
          {expanded ? (
            <>
              <span>收起面板</span>
              <ChevronUp className="h-3.5 w-3.5" />
            </>
          ) : (
            <>
              <span>展开测量 / 对比照</span>
              <ChevronDown className="h-3.5 w-3.5" />
            </>
          )}
        </button>
      </div>

      {expanded && (
        <div className="space-y-4 pt-1 border-t border-slate-100">
          {/* Sub-Tabs */}
          <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setSubTab('measurements')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs sm:text-sm font-semibold transition cursor-pointer ${
                subTab === 'measurements'
                  ? 'bg-white text-teal-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Ruler className="h-4 w-4" />
              <span>围度与海军体脂 / FFMI</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('photos')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs sm:text-sm font-semibold transition cursor-pointer ${
                subTab === 'photos'
                  ? 'bg-white text-teal-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Camera className="h-4 w-4" />
              <span>纯本地隐私形体对比照</span>
            </button>
          </div>

          {formNotice && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
              ✅ {formNotice}
            </div>
          )}

          {formError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              {formError}
            </div>
          )}

          {/* Sub-Tab 1: Tape Measurements + Live US Navy Body Fat % + FFMI */}
          {subTab === 'measurements' && (
            <div className="space-y-4">
              <form onSubmit={handleSaveMeasurements} className="space-y-3.5">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="space-y-1">
                    <label
                      htmlFor="measure-waist"
                      className="block text-[11px] font-semibold text-slate-700"
                    >
                      腰围 (cm) *
                    </label>
                    <input
                      id="measure-waist"
                      type="number"
                      inputMode="decimal"
                      step="0.1"
                      min={40}
                      max={180}
                      value={waistInput}
                      onChange={(e) => setWaistInput(e.target.value)}
                      placeholder={profile.gender === 'male' ? '肚脐平齐如 78' : '最细处如 66'}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm font-bold text-slate-900 tabular-nums focus:border-teal-500 focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="measure-neck"
                      className="block text-[11px] font-semibold text-slate-700"
                    >
                      颈围 (cm) *
                    </label>
                    <input
                      id="measure-neck"
                      type="number"
                      inputMode="decimal"
                      step="0.1"
                      min={20}
                      max={65}
                      value={neckInput}
                      onChange={(e) => setNeckInput(e.target.value)}
                      placeholder={profile.gender === 'male' ? '喉结下方如 38' : '如 32'}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm font-bold text-slate-900 tabular-nums focus:border-teal-500 focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="measure-hip"
                      className="block text-[11px] font-semibold text-slate-700"
                    >
                      臀围 (cm){profile.gender === 'female' ? ' *' : ' 选填'}
                    </label>
                    <input
                      id="measure-hip"
                      type="number"
                      inputMode="decimal"
                      step="0.1"
                      min={50}
                      max={180}
                      value={hipInput}
                      onChange={(e) => setHipInput(e.target.value)}
                      placeholder="最宽处如 94"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm font-bold text-slate-900 tabular-nums focus:border-teal-500 focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="measure-weight"
                      className="block text-[11px] font-semibold text-slate-700"
                    >
                      当日体重 (kg)
                    </label>
                    <input
                      id="measure-weight"
                      type="number"
                      inputMode="decimal"
                      step="0.1"
                      min={25}
                      max={250}
                      value={weightInput}
                      onChange={(e) => setWeightInput(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm font-bold text-slate-900 tabular-nums focus:border-teal-500 focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                {/* Optional Bodybuilding Tape Fields */}
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="space-y-1">
                    <label htmlFor="measure-chest" className="block text-[11px] text-slate-500">
                      胸围 (cm) 选填
                    </label>
                    <input
                      id="measure-chest"
                      type="number"
                      inputMode="decimal"
                      step="0.1"
                      value={chestInput}
                      onChange={(e) => setChestInput(e.target.value)}
                      placeholder="如 100"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-1.5 text-xs font-semibold text-slate-900 tabular-nums focus:border-teal-500 focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="measure-arm" className="block text-[11px] text-slate-500">
                      臂围 (cm) 选填
                    </label>
                    <input
                      id="measure-arm"
                      type="number"
                      inputMode="decimal"
                      step="0.1"
                      value={armInput}
                      onChange={(e) => setArmInput(e.target.value)}
                      placeholder="如 38"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-1.5 text-xs font-semibold text-slate-900 tabular-nums focus:border-teal-500 focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="measure-thigh" className="block text-[11px] text-slate-500">
                      大腿围 (cm) 选填
                    </label>
                    <input
                      id="measure-thigh"
                      type="number"
                      inputMode="decimal"
                      step="0.1"
                      value={thighInput}
                      onChange={(e) => setThighInput(e.target.value)}
                      placeholder="如 58"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-1.5 text-xs font-semibold text-slate-900 tabular-nums focus:border-teal-500 focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                {/* Live US Navy BF% + FFMI Preview Strip */}
                {liveBodyFatPercent !== null && liveFfmi ? (
                  <div className="rounded-xl border border-teal-200/80 bg-gradient-to-r from-teal-50/80 to-emerald-50/70 p-3.5 space-y-2 tabular-nums">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-teal-900">
                        实时测算结果（按身高 {profile.heightCm} cm ·{' '}
                        {profile.gender === 'male' ? '男' : '女'}）
                      </span>
                      <span className="rounded-full bg-teal-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                        {liveFfmi.tierLabel}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <div className="rounded-lg bg-white/80 px-2.5 py-2">
                        <div className="text-[10px] text-slate-500">美国海军体脂率</div>
                        <div className="text-base font-extrabold text-teal-800">
                          {liveBodyFatPercent}%
                        </div>
                      </div>
                      <div className="rounded-lg bg-white/80 px-2.5 py-2">
                        <div className="text-[10px] text-slate-500">无脂瘦体重</div>
                        <div className="text-base font-extrabold text-emerald-800">
                          {liveFfmi.leanMassKg} kg
                        </div>
                      </div>
                      <div className="rounded-lg bg-white/80 px-2.5 py-2">
                        <div className="text-[10px] text-slate-500">标化 FFMI</div>
                        <div className="text-base font-extrabold text-indigo-800">
                          {liveFfmi.normalizedFfmi}
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-3 py-2.5 text-xs text-slate-500">
                    填写上方晨起空腹腰围、颈围{profile.gender === 'female' ? '与臀围' : ''}后，自动实时算出美国海军体脂率与自然肌肉量指数（FFMI）。
                  </div>
                )}

                <button
                  type="submit"
                  disabled={saving}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-60 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition cursor-pointer"
                >
                  <Check className="h-4 w-4" />
                  {saving ? '保存中...' : `保存 ${selectedDate} 体态围度档案`}
                </button>
              </form>

              {/* Recomposition Signal Banner */}
              {recompSignal && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs font-medium text-emerald-900 leading-relaxed">
                  {recompSignal.headline}
                </div>
              )}

              {/* Historical Measurements List */}
              {allMeasurements.filter((m) => m.waistCm > 0).length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-slate-700">历史围度与体脂档案</div>
                  <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200/70 bg-slate-50/40 px-3">
                    {allMeasurements
                      .filter((m) => m.waistCm > 0)
                      .slice()
                      .reverse()
                      .slice(0, 6)
                      .map((entry) => (
                        <li
                          key={entry.id}
                          className="py-2.5 flex items-center justify-between gap-2 text-xs tabular-nums"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-2 font-semibold text-slate-800">
                              <span>{entry.date}</span>
                              <span>腰 {entry.waistCm}cm</span>
                              <span>颈 {entry.neckCm}cm</span>
                              {entry.bodyFatPercent !== undefined && (
                                <span className="rounded bg-teal-100 px-1.5 py-0.5 text-[11px] text-teal-800">
                                  体脂 {entry.bodyFatPercent}%
                                </span>
                              )}
                              {entry.normalizedFfmi !== undefined && (
                                <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-[11px] text-indigo-800">
                                  FFMI {entry.normalizedFfmi}
                                </span>
                              )}
                            </div>
                            {(entry.chestCm || entry.armCm || entry.thighCm) && (
                              <div className="text-[11px] text-slate-500">
                                {entry.chestCm ? `胸 ${entry.chestCm}cm ` : ''}
                                {entry.armCm ? `臂 ${entry.armCm}cm ` : ''}
                                {entry.thighCm ? `腿 ${entry.thighCm}cm` : ''}
                              </div>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => void bodyMeasurementRepo.softDelete(entry.id)}
                            aria-label={`删除 ${entry.date} 围度记录`}
                            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </li>
                      ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* Sub-Tab 2: 100% Local-Only Dual-Date Physique Progress Photos */}
          {subTab === 'photos' && (
            <div className="space-y-4">
              <div className="flex items-start gap-2 rounded-xl border border-emerald-200/80 bg-emerald-50/70 px-3.5 py-2.5 text-xs font-medium text-emerald-900 leading-relaxed">
                <Lock className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>
                  <strong>100% 纯本地隐私隔离</strong>：所有形体对比照经本地 Canvas 压缩后仅保存在当前设备 IndexedDB，即使开启云同步也会自动剥离照片字段、绝不上传云端。
                </span>
              </div>

              {/* Upload 3 Pose Slots for selectedDate */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-700 tabular-nums">
                  上传 / 更新 {selectedDate} 形体照（正 / 侧 / 背）
                </div>
                <div className="grid grid-cols-3 gap-2.5">
                  {POSE_OPTIONS.map((pose) => {
                    const photoUrl = todayMeasurement?.localPhotos?.[pose.id];
                    const busy = uploadingPose === pose.id;
                    return (
                      <div
                        key={pose.id}
                        className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-2 space-y-2 flex flex-col justify-between"
                      >
                        <div className="text-center">
                          <div className="text-xs font-bold text-slate-800">{pose.label}</div>
                          <div className="text-[10px] text-slate-400 truncate">{pose.hint}</div>
                        </div>

                        {photoUrl ? (
                          <div className="relative aspect-[3/4] w-full overflow-hidden rounded-lg bg-slate-900">
                            <img
                              src={photoUrl}
                              alt={`${selectedDate} ${pose.label}`}
                              className="h-full w-full object-cover"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                void bodyMeasurementRepo.removePosePhoto(selectedDate, pose.id)
                              }
                              aria-label={`移除 ${selectedDate} ${pose.label} 照片`}
                              className="absolute top-1.5 right-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-white hover:bg-rose-600 transition cursor-pointer"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        ) : (
                          <label className="aspect-[3/4] w-full rounded-lg border border-dashed border-slate-300 bg-white hover:border-teal-400 hover:bg-teal-50/40 flex flex-col items-center justify-center gap-1.5 text-slate-400 hover:text-teal-600 transition cursor-pointer">
                            <Upload className="h-4 w-4" />
                            <span className="text-[11px] font-medium">
                              {busy ? '压缩中...' : '选择照片'}
                            </span>
                            <input
                              type="file"
                              accept="image/*"
                              disabled={busy}
                              onChange={(e) => void handlePhotoUpload(pose.id, e)}
                              className="sr-only"
                            />
                          </label>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Dual-Date Before/After Side-by-Side Comparator */}
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-800">双日期同角度形体对比</span>
                  <div className="flex items-center gap-1">
                    {POSE_OPTIONS.map((pose) => (
                      <button
                        key={pose.id}
                        type="button"
                        onClick={() => setComparePose(pose.id)}
                        className={`rounded-lg px-2 py-1 text-[11px] font-semibold transition cursor-pointer ${
                          comparePose === pose.id
                            ? 'bg-teal-600 text-white'
                            : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {pose.label.split(' ')[0]}
                      </button>
                    ))}
                  </div>
                </div>

                {datesWithPhotosForPose.length === 0 ? (
                  <p className="text-xs text-slate-500 text-center py-4">
                    还没有上传「{POSE_OPTIONS.find((p) => p.id === comparePose)?.label}」照片，在上方选图即可本地留档。
                  </p>
                ) : datesWithPhotosForPose.length === 1 ? (
                  <div className="space-y-2 text-center">
                    <div className="mx-auto max-w-[180px] aspect-[3/4] overflow-hidden rounded-xl border border-slate-200 bg-slate-900">
                      <img
                        src={datesWithPhotosForPose[0].localPhotos?.[comparePose]}
                        alt={datesWithPhotosForPose[0].date}
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <p className="text-xs text-slate-500 tabular-nums">
                      已存起点 {datesWithPhotosForPose[0].date} · 下次切换日期再拍一张即可开启左右双日期并排对比！
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-2 gap-2.5">
                      <select
                        aria-label="对比起点日期"
                        value={resolvedLeftDate}
                        onChange={(e) => setLeftCompareDate(e.target.value)}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 tabular-nums"
                      >
                        {datesWithPhotosForPose.map((m) => (
                          <option key={`l-${m.date}`} value={m.date}>
                            起点：{m.date}
                          </option>
                        ))}
                      </select>

                      <select
                        aria-label="对比终点日期"
                        value={resolvedRightDate}
                        onChange={(e) => setRightCompareDate(e.target.value)}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 tabular-nums"
                      >
                        {datesWithPhotosForPose.map((m) => (
                          <option key={`r-${m.date}`} value={m.date}>
                            终点：{m.date}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      {[leftEntry, rightEntry].map((entry, idx) => (
                        <div
                          key={idx}
                          className="rounded-xl border border-slate-200 bg-white overflow-hidden"
                        >
                          {entry?.localPhotos?.[comparePose] && (
                            <div className="aspect-[3/4] w-full bg-slate-900">
                              <img
                                src={entry.localPhotos[comparePose]}
                                alt={`${entry.date} ${comparePose}`}
                                className="h-full w-full object-cover"
                              />
                            </div>
                          )}
                          <div className="p-2 text-[11px] text-slate-700 tabular-nums space-y-0.5">
                            <div className="font-bold text-slate-900">{entry?.date}</div>
                            <div>
                              {entry?.weightKg ? `${entry.weightKg}kg · ` : ''}
                              {entry?.waistCm ? `腰 ${entry.waistCm}cm` : ''}
                              {entry?.bodyFatPercent !== undefined
                                ? ` · ${entry.bodyFatPercent}%`
                                : ''}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* AI Batch 2 Upgrade 6: Opt-In P2P Private AI Visual Physique Assessor */}
              <PhysiqueAiAssessorPanel
                selectedDate={selectedDate}
                profile={profile}
                todayMeasurement={todayMeasurement}
                latestPhotoEntry={latestPhotoEntry}
                leftEntry={leftEntry}
                rightEntry={rightEntry}
                comparePose={comparePose}
                onOpenSettings={onOpenSettings}
              />
            </div>
          )}
        </div>
      )}
    </section>
  );
}
