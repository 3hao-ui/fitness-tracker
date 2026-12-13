import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Capacitor } from '@capacitor/core';
import {
  AlertCircle,
  AlertTriangle,
  Camera,
  Check,
  Copy,
  Crosshair,
  ImagePlus,
  Loader2,
  X
} from 'lucide-react';
import { snipeMenuWithAi } from '../../ai/aiClient';
import {
  compressDataUrl,
  compressImageFile,
  type CompressedMealPhoto
} from '../../ai/imageCompressor';
import type { AiMenuCombo, AiMenuSniperResult } from '../../ai/schemas';
import { dailyStatusRepo, mealRepo, workoutRepo } from '../../db/database';
import { summarizeDailyEnergy } from '../../domain/energy';
import { useSettingsStore } from '../../settings/settingsStore';
import type { CarbDayType, MealType, UserProfile, WorkoutTimingTag } from '../../types/models';

export interface MenuSniperPanelProps {
  selectedDate: string;
  profile: UserProfile;
  mealType: MealType;
  timingTag?: WorkoutTimingTag;
  onSaved: (toast: string) => void;
}

function roundOne(val: number): number {
  return Math.round(val * 10) / 10;
}

const EXAMPLE_MENU_TEXT =
  '广式烧腊外卖：隆江猪脚饭、白切鸡饭、脆皮烧鸭饭、蜜汁叉烧饭、白切鸡双拼瘦叉烧、卤蛋、白灼菜心、老火例汤';

export function MenuSniperPanel({
  selectedDate,
  profile,
  mealType,
  timingTag,
  onSaved
}: MenuSniperPanelProps) {
  const settings = useSettingsStore((state) => state.settings);
  const supportsVision = settings.ai.visionModel.trim().length > 0;

  const dailyMeals = useLiveQuery(() => mealRepo.listByDate(selectedDate), [selectedDate]) ?? [];
  const dailyWorkouts =
    useLiveQuery(() => workoutRepo.listByDate(selectedDate), [selectedDate]) ?? [];
  const dailyStatus = useLiveQuery(() => dailyStatusRepo.getByDate(selectedDate), [selectedDate]);

  const effectiveCarbDayType: CarbDayType = profile.enableCarbCycle
    ? (dailyStatus?.carbDayType ?? 'standard')
    : 'standard';

  const summary = useMemo(
    () => summarizeDailyEnergy(profile, dailyMeals, dailyWorkouts, effectiveCarbDayType),
    [profile, dailyMeals, dailyWorkouts, effectiveCarbDayType]
  );

  const remProtein = Math.max(0, roundOne(summary.effectiveTargets.targetProteinG - summary.proteinG));
  const remCarbs = Math.max(0, roundOne(summary.effectiveTargets.targetCarbsG - summary.carbsG));
  const remFat = Math.max(0, roundOne(summary.effectiveTargets.targetFatG - summary.fatG));
  const remSodium = Math.max(0, Math.round(summary.effectiveTargetSodiumMg - summary.sodiumMg));

  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  const [photo, setPhoto] = useState<CompressedMealPhoto | null>(null);
  const [compressingPhoto, setCompressingPhoto] = useState(false);
  const [menuText, setMenuText] = useState('');
  const [sniping, setSniping] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [result, setResult] = useState<AiMenuSniperResult | null>(null);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [loggingIdx, setLoggingIdx] = useState<number | null>(null);

  const handleNativePhotoCapture = async () => {
    try {
      setErrorMessage(null);
      setCompressingPhoto(true);
      const { Camera: CapCamera, CameraResultType, CameraSource } = await import(
        '@capacitor/camera'
      );
      const captured = await CapCamera.getPhoto({
        quality: 85,
        allowEditing: false,
        resultType: CameraResultType.DataUrl,
        source: CameraSource.Prompt,
        promptLabelHeader: '拍摄菜单 / 选择外卖截图',
        promptLabelPhoto: '从相册选取',
        promptLabelPicture: '立即拍照',
        promptLabelCancel: '取消'
      });
      if (captured.dataUrl) {
        const compressed = await compressDataUrl(captured.dataUrl);
        setPhoto(compressed);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (!/cancel|dismiss|user/i.test(msg)) {
        setErrorMessage(msg || '调用相机失败，请重试');
      }
    } finally {
      setCompressingPhoto(false);
    }
  };

  const handleWebFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      setErrorMessage(null);
      setCompressingPhoto(true);
      const compressed = await compressImageFile(file);
      setPhoto(compressed);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : '图片压缩失败，请更换照片重试');
    } finally {
      setCompressingPhoto(false);
      event.target.value = '';
    }
  };

  const handleSnipe = async () => {
    if (sniping) return;
    if (!menuText.trim() && !photo) {
      setErrorMessage('请上传餐厅菜单/外卖截图，或输入纠结的菜品列表');
      return;
    }

    try {
      setSniping(true);
      setErrorMessage(null);
      const parsed = await snipeMenuWithAi(settings.ai, {
        menuText: menuText.trim(),
        photo: photo ?? undefined,
        goalType: profile.goalType,
        remainingCalories: summary.remainingCalories,
        remainingProteinG: remProtein,
        remainingCarbsG: remCarbs,
        remainingFatG: remFat,
        remainingSodiumMg: remSodium
      });
      setResult(parsed);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : '菜单狙击分析失败，请重试');
    } finally {
      setSniping(false);
    }
  };

  const handleCopyMerchantNote = async (idx: number, note: string) => {
    try {
      await navigator.clipboard.writeText(note);
      setCopiedIdx(idx);
      window.setTimeout(() => setCopiedIdx((prev) => (prev === idx ? null : prev)), 2000);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  const handleLogCombo = async (idx: number, combo: AiMenuCombo) => {
    if (loggingIdx !== null) return;
    try {
      setLoggingIdx(idx);
      await mealRepo.add({
        date: selectedDate,
        mealType,
        timingTag,
        title: combo.title,
        portionNote: combo.portionNote || '外食狙击优选',
        calories: Math.round(combo.calories),
        proteinG: roundOne(combo.proteinG),
        carbsG: roundOne(combo.carbsG),
        fatG: roundOne(combo.fatG),
        fiberG: roundOne(combo.fiberG ?? 0),
        sodiumMg: Math.round(combo.sodiumMg ?? 0),
        potassiumMg: Math.round(combo.potassiumMg ?? 0),
        items: combo.items ?? [],
        source: 'ai'
      });
      onSaved(`已记入外食优选「${combo.title}」(${Math.round(combo.calories)} kcal)`);
    } finally {
      setLoggingIdx(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Live Remaining Budget Strip */}
      <div className="rounded-2xl border border-amber-200/80 bg-gradient-to-r from-amber-50 via-orange-50/60 to-white px-4 py-3 space-y-1">
        <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
          <Crosshair className="h-4 w-4 text-amber-600 shrink-0" />
          <span>按今日实时剩余营养缺口，为你狙击菜单最优点法</span>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-700 tabular-nums">
          <span>
            剩余热量 <strong className="text-emerald-700">{summary.remainingCalories} kcal</strong>
          </span>
          <span>
            蛋白还差 <strong className="text-slate-900">{remProtein}g</strong>
          </span>
          <span>
            碳水还差 <strong className="text-slate-900">{remCarbs}g</strong>
          </span>
          <span>
            脂肪还差 <strong className="text-slate-900">{remFat}g</strong>
          </span>
          <span>
            剩余钠额度 <strong className="text-indigo-700">{remSodium}mg</strong>
          </span>
        </div>
      </div>

      {/* Input Card */}
      <div className="rounded-2xl bg-white border border-slate-200/70 shadow-sm p-4 sm:p-5 space-y-4">
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleWebFileChange}
          className="hidden"
        />
        <input
          ref={galleryInputRef}
          type="file"
          accept="image/*"
          onChange={handleWebFileChange}
          className="hidden"
        />

        {photo ? (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 flex items-center gap-3">
            <img
              src={photo.thumbDataUrl}
              alt="待分析菜单截图"
              className="h-16 w-16 rounded-lg object-cover border border-slate-200 shrink-0"
            />
            <div className="min-w-0 flex-1 space-y-1">
              <div className="text-xs font-semibold text-slate-800">已选择菜单 / 外卖截图</div>
              <button
                type="button"
                onClick={() => setPhoto(null)}
                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 px-2 py-1 text-[11px] font-medium text-rose-700 transition cursor-pointer"
              >
                <X className="h-3 w-3" />
                移除图片
              </button>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-3.5 flex flex-col sm:flex-row items-center justify-between gap-2.5">
            <div className="text-xs text-slate-600">
              <div className="font-semibold text-slate-800">
                {compressingPhoto ? '正在压缩图片...' : '拍餐厅菜单 / 传美团饿了么截图（可选）'}
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {supportsVision
                  ? '直接截屏点菜页面，AI 帮你挑出高蛋白不踩雷的 Top 3 组合'
                  : '当前为纯文本模型，直接把纠结的菜名或店名打在下方即可'}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto">
              {Capacitor.isNativePlatform() ? (
                <button
                  type="button"
                  disabled={compressingPhoto}
                  onClick={() => void handleNativePhotoCapture()}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-white hover:bg-amber-50 border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition cursor-pointer"
                >
                  <Camera className="h-3.5 w-3.5 text-amber-600" />
                  拍菜单 / 选截图
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={compressingPhoto}
                    onClick={() => cameraInputRef.current?.click()}
                    className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 rounded-xl bg-white hover:bg-amber-50 border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition cursor-pointer"
                  >
                    <Camera className="h-3.5 w-3.5 text-amber-600" />
                    拍菜单
                  </button>
                  <button
                    type="button"
                    disabled={compressingPhoto}
                    onClick={() => galleryInputRef.current?.click()}
                    className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition cursor-pointer"
                  >
                    <ImagePlus className="h-3.5 w-3.5" />
                    选外卖截图
                  </button>
                </>
              )}
            </div>
          </div>
        )}

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="ai-menu-sniper-text" className="text-xs font-medium text-slate-600">
              或直接输入店名 / 正在纠结的几个菜品
            </label>
            <button
              type="button"
              onClick={() => setMenuText(EXAMPLE_MENU_TEXT)}
              className="text-[11px] font-semibold text-amber-700 hover:text-amber-800 transition cursor-pointer"
            >
              填入广式烧腊示例
            </button>
          </div>
          <textarea
            id="ai-menu-sniper-text"
            rows={3}
            value={menuText}
            onChange={(e) => setMenuText(e.target.value)}
            placeholder="例如：中午点川菜/麻辣烫/轻食/广式烧腊，纠结白切鸡饭、猪脚饭、叉烧饭、烫青菜..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/20 resize-none"
          />
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700"
          >
            <AlertCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="button"
            disabled={sniping || compressingPhoto || (!menuText.trim() && !photo)}
            onClick={() => void handleSnipe()}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:bg-slate-200 disabled:text-slate-400 px-5 py-2.5 text-sm font-semibold text-white shadow-sm shadow-amber-600/20 transition cursor-pointer disabled:cursor-not-allowed"
          >
            {sniping ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                正在对比今日缺口狙击最优菜...
              </>
            ) : (
              <>
                <Crosshair className="h-4 w-4" />
                帮我挑最优点菜方案
              </>
            )}
          </button>
        </div>
      </div>

      {/* Results */}
      {result && (
        <div className="space-y-3">
          {result.landmines.length > 0 && (
            <div className="rounded-2xl border border-rose-200 bg-rose-50/80 p-3.5 space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-rose-800">
                <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />
                <span>本菜单重油/高钠刺客避雷榜</span>
              </div>
              <ul className="space-y-1 text-xs text-rose-700 list-disc pl-4">
                {result.landmines.map((mine, idx) => (
                  <li key={idx}>{mine}</li>
                ))}
              </ul>
            </div>
          )}

          {result.recommendations.map((combo, idx) => (
            <div
              key={`${combo.title}-${idx}`}
              className="rounded-2xl bg-white border border-emerald-200/80 shadow-sm p-4 space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="inline-flex items-center gap-1.5">
                    <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white">
                      优选 #{idx + 1}
                    </span>
                    <h4 className="text-sm sm:text-base font-bold text-slate-900">{combo.title}</h4>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">{combo.portionNote}</p>
                </div>
                <span className="rounded-xl bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-sm font-bold text-emerald-700 tabular-nums shrink-0">
                  {Math.round(combo.calories)} kcal
                </span>
              </div>

              <p className="text-xs text-emerald-900 bg-emerald-50/60 border border-emerald-200/60 rounded-xl px-3 py-2">
                🎯 {combo.whyItFits}
              </p>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-slate-700 tabular-nums">
                <span className="text-emerald-700 font-bold">蛋 {roundOne(combo.proteinG)}g</span>
                <span className="text-amber-700">碳 {roundOne(combo.carbsG)}g</span>
                <span className="text-rose-700">脂 {roundOne(combo.fatG)}g</span>
                <span className="text-indigo-700">钠 {Math.round(combo.sodiumMg ?? 0)}mg</span>
              </div>

              {/* Copyable Merchant Order Note */}
              <div className="rounded-xl border border-amber-200/80 bg-amber-50/70 px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="text-xs text-amber-900">
                  <span className="font-bold">给商家备注：</span>
                  <span>{combo.merchantNote}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyMerchantNote(idx, combo.merchantNote)}
                  className="inline-flex items-center justify-center gap-1 rounded-lg bg-white border border-amber-300 hover:bg-amber-100/70 px-2.5 py-1 text-[11px] font-semibold text-amber-900 transition cursor-pointer shrink-0"
                >
                  {copiedIdx === idx ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-600" />
                      已复制
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      复制备注
                    </>
                  )}
                </button>
              </div>

              <button
                type="button"
                disabled={loggingIdx !== null}
                onClick={() => void handleLogCombo(idx, combo)}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-xs transition cursor-pointer"
              >
                <Check className="h-4 w-4" />
                {loggingIdx === idx ? '正在记入...' : '就点这套 · 直接记入本餐'}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
