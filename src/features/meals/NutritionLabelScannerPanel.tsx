import { useRef, useState, type ChangeEvent } from 'react';
import { Capacitor } from '@capacitor/core';
import {
  AlertCircle,
  AlertTriangle,
  Camera,
  Check,
  ImagePlus,
  Loader2,
  RotateCcw,
  ScanBarcode,
  ShieldAlert,
  ShieldCheck,
  Star,
  X
} from 'lucide-react';
import { scanNutritionLabelWithAi } from '../../ai/aiClient';
import {
  compressDataUrl,
  compressImageFile,
  type CompressedMealPhoto
} from '../../ai/imageCompressor';
import type { AiNutritionLabelResult } from '../../ai/schemas';
import { favoriteRepo, mealRepo } from '../../db/database';
import { sodiumToSaltGrams } from '../../domain/energy';
import { useSettingsStore } from '../../settings/settingsStore';
import type { MealType, WorkoutTimingTag } from '../../types/models';

export interface NutritionLabelScannerPanelProps {
  selectedDate: string;
  mealType: MealType;
  timingTag?: WorkoutTimingTag;
  onSaved: (toast: string) => void;
}

function roundOne(val: number): number {
  return Math.round(val * 10) / 10;
}

const EXAMPLE_LABEL_TEXT =
  '某品牌全麦苏打饼干：每100g 能量 1850kJ，蛋白质 8.5g，脂肪 18.4g，碳水化合物 58.2g，膳食纤维 3.1g，钠 680mg；净含量 120g（内含4小包，每包30g）。配料：小麦粉、起酥油、全麦粉(12%)、白砂糖、麦芽糊精、食用盐。';

export function NutritionLabelScannerPanel({
  selectedDate,
  mealType,
  timingTag,
  onSaved
}: NutritionLabelScannerPanelProps) {
  const settings = useSettingsStore((state) => state.settings);
  const supportsVision = settings.ai.visionModel.trim().length > 0;

  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  const [photo, setPhoto] = useState<CompressedMealPhoto | null>(null);
  const [compressingPhoto, setCompressingPhoto] = useState(false);
  const [labelText, setLabelText] = useState('');
  const [scanning, setScanning] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [result, setResult] = useState<AiNutritionLabelResult | null>(null);
  const [eatenGramsInput, setEatenGramsInput] = useState('100');
  const [saveToFavorites, setSaveToFavorites] = useState(false);
  const [saving, setSaving] = useState(false);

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
        promptLabelHeader: '拍摄包装营养表 / 配料表',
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

  const handleScan = async () => {
    if (scanning) return;
    if (!labelText.trim() && !photo) {
      setErrorMessage('请拍摄/上传营养成分表照片，或粘贴营养表和配料表文字');
      return;
    }

    try {
      setScanning(true);
      setErrorMessage(null);
      const parsed = await scanNutritionLabelWithAi(settings.ai, {
        labelText: labelText.trim(),
        photo: photo ?? undefined
      });
      setResult(parsed);
      setEatenGramsInput(String(Math.round(parsed.servingGrams || 100)));
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : '营养表解析失败，请稍后重试');
    } finally {
      setScanning(false);
    }
  };

  const eatenGrams = Math.max(1, Number(eatenGramsInput) || 0);
  const basisGrams = result
    ? result.basisType === 'per_serving'
      ? Math.max(1, result.servingGrams)
      : 100
    : 100;
  const scaleFactor = eatenGrams / basisGrams;

  const scaled = result
    ? {
        calories: Math.round(result.caloriesPerBasis * scaleFactor),
        proteinG: roundOne(result.proteinGPerBasis * scaleFactor),
        carbsG: roundOne(result.carbsGPerBasis * scaleFactor),
        fatG: roundOne(result.fatGPerBasis * scaleFactor),
        fiberG: roundOne(result.fiberGPerBasis * scaleFactor),
        sodiumMg: Math.round(result.sodiumMgPerBasis * scaleFactor),
        potassiumMg: Math.round(result.potassiumMgPerBasis * scaleFactor)
      }
    : null;

  const handleSave = async () => {
    if (!result || !scaled || saving) return;
    const portionNote = `${roundOne(eatenGrams)}g (包装营养表精算)`;
    try {
      setSaving(true);
      await mealRepo.add({
        date: selectedDate,
        mealType,
        timingTag,
        title: result.productName,
        portionNote,
        calories: scaled.calories,
        proteinG: scaled.proteinG,
        carbsG: scaled.carbsG,
        fatG: scaled.fatG,
        fiberG: scaled.fiberG,
        sodiumMg: scaled.sodiumMg,
        potassiumMg: scaled.potassiumMg,
        items: [
          {
            name: result.productName,
            amountDesc: `${roundOne(eatenGrams)}g`,
            calories: scaled.calories,
            proteinG: scaled.proteinG,
            carbsG: scaled.carbsG,
            fatG: scaled.fatG,
            fiberG: scaled.fiberG,
            sodiumMg: scaled.sodiumMg,
            potassiumMg: scaled.potassiumMg
          }
        ],
        source: 'ai',
        localPhotoDataUrl: photo?.thumbDataUrl
      });

      if (saveToFavorites) {
        await favoriteRepo.add({
          name: result.productName,
          defaultPortionDesc: portionNote,
          calories: scaled.calories,
          proteinG: scaled.proteinG,
          carbsG: scaled.carbsG,
          fatG: scaled.fatG,
          fiberG: scaled.fiberG,
          sodiumMg: scaled.sodiumMg,
          potassiumMg: scaled.potassiumMg,
          timingTag
        });
      }

      const savedName = result.productName;
      const savedKcal = scaled.calories;
      const savedFav = saveToFavorites;
      setResult(null);
      setPhoto(null);
      setLabelText('');
      setSaveToFavorites(false);
      onSaved(
        savedFav
          ? `已记入「${savedName}」(${savedKcal} kcal) 并加入常吃`
          : `已记入「${savedName}」(${savedKcal} kcal)`
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-white border border-slate-200/70 shadow-sm p-4 sm:p-5 space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-violet-50 text-violet-600 shrink-0">
              <ScanBarcode className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                国标 GB 28050 营养表（kJ→kcal）与配料刺客扫描
              </h3>
              <p className="text-xs text-slate-500">
                自动将包装上的千焦 (kJ) ÷ 4.184 换算为千卡，揪出起酥油/果葡糖浆/隐形高钠刺客
              </p>
            </div>
          </div>
          {!supportsVision && (
            <span className="rounded-full bg-amber-50 border border-amber-200/70 px-2.5 py-0.5 text-[11px] font-medium text-amber-700 shrink-0">
              纯文本模式可用
            </span>
          )}
        </div>

        {/* Photo Upload */}
        <div>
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
                alt="待解析营养成分表照片"
                className="h-16 w-16 rounded-lg object-cover border border-slate-200 shrink-0"
              />
              <div className="min-w-0 flex-1 space-y-1">
                <div className="text-xs font-semibold text-slate-800">已上传营养表 / 配料表照片</div>
                <button
                  type="button"
                  onClick={() => setPhoto(null)}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 px-2 py-1 text-[11px] font-medium text-rose-700 transition cursor-pointer"
                >
                  <X className="h-3 w-3" />
                  移除照片
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-3.5 flex flex-col sm:flex-row items-center justify-between gap-2.5">
              <div className="text-xs text-slate-600">
                <div className="font-semibold text-slate-800">
                  {compressingPhoto ? '正在压缩照片...' : '拍食品背面营养表 + 配料表（可选）'}
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {supportsVision
                    ? '支持直接拍便利店零食、蛋白棒、即食鸡胸、麦片背面'
                    : '当前模型为纯文本（如 DeepSeek），可直接把商品详情页文字粘贴到下方'}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto">
                {Capacitor.isNativePlatform() ? (
                  <button
                    type="button"
                    disabled={compressingPhoto}
                    onClick={() => void handleNativePhotoCapture()}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-white hover:bg-violet-50 border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition cursor-pointer"
                  >
                    <Camera className="h-3.5 w-3.5 text-violet-600" />
                    拍营养表
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={compressingPhoto}
                      onClick={() => cameraInputRef.current?.click()}
                      className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 rounded-xl bg-white hover:bg-violet-50 border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition cursor-pointer"
                    >
                      <Camera className="h-3.5 w-3.5 text-violet-600" />
                      拍营养表
                    </button>
                    <button
                      type="button"
                      disabled={compressingPhoto}
                      onClick={() => galleryInputRef.current?.click()}
                      className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition cursor-pointer"
                    >
                      <ImagePlus className="h-3.5 w-3.5" />
                      选相册
                    </button>
                  </>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Text Paste Fallback / Supplement */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="ai-label-text" className="text-xs font-medium text-slate-600">
              或粘贴营养成分表与配料表文字（纯文本模型同样精准换算）
            </label>
            <button
              type="button"
              onClick={() => setLabelText(EXAMPLE_LABEL_TEXT)}
              className="text-[11px] font-semibold text-violet-600 hover:text-violet-700 transition cursor-pointer"
            >
              填入示例测试
            </button>
          </div>
          <textarea
            id="ai-label-text"
            rows={3}
            value={labelText}
            onChange={(e) => setLabelText(e.target.value)}
            placeholder="例如：每100g 能量 1850kJ，蛋白质 8.5g，脂肪 18.4g，碳水 58.2g，钠 680mg；配料：小麦粉、起酥油、白砂糖..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-violet-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-violet-500/20 resize-none"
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
            disabled={scanning || compressingPhoto || (!labelText.trim() && !photo)}
            onClick={() => void handleScan()}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-violet-600 hover:bg-violet-700 disabled:bg-slate-200 disabled:text-slate-400 px-5 py-2.5 text-sm font-semibold text-white shadow-sm shadow-violet-600/20 transition cursor-pointer disabled:cursor-not-allowed"
          >
            {scanning ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                正在换算千焦并审查配料表...
              </>
            ) : (
              <>
                <ScanBarcode className="h-4 w-4" />
                AI 换算热量并查刺客
              </>
            )}
          </button>
        </div>
      </div>

      {/* Parsed Nutrition Label Result Card */}
      {result && scaled && (
        <div className="rounded-2xl bg-white border-2 border-violet-200 shadow-sm p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="text-base font-bold text-slate-900">{result.productName}</h4>
                {result.cleanLevel === 'clean' && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-xs font-bold text-emerald-700">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    配料干净
                  </span>
                )}
                {result.cleanLevel === 'moderate' && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-xs font-bold text-amber-800">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    适度加工 · 注意控量
                  </span>
                )}
                {result.cleanLevel === 'assassin' && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 border border-rose-200 px-2.5 py-0.5 text-xs font-bold text-rose-700">
                    <ShieldAlert className="h-3.5 w-3.5" />
                    🚨 配料表刺客预警
                  </span>
                )}
              </div>
              {result.energyKjPerBasis !== undefined && result.energyKjPerBasis > 0 && (
                <p className="text-xs font-medium text-violet-700 tabular-nums">
                  国标千焦换算：{result.basisLabel} {result.energyKjPerBasis} kJ ÷ 4.184 ={' '}
                  <strong>{result.caloriesPerBasis} kcal</strong>
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={() => setResult(null)}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 transition cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              重新扫描
            </button>
          </div>

          {/* Ingredient Assassin Warnings */}
          {result.assassinWarnings.length > 0 && (
            <div className="rounded-xl border border-rose-200 bg-rose-50/80 p-3 space-y-1.5">
              <div className="text-xs font-bold text-rose-800">揪出的配料表隐患：</div>
              <ul className="space-y-1 text-xs text-rose-700 list-disc pl-4">
                {result.assassinWarnings.map((warn, idx) => (
                  <li key={idx}>{warn}</li>
                ))}
              </ul>
            </div>
          )}

          <p className="rounded-xl bg-slate-50 border border-slate-200/70 px-3 py-2 text-xs text-slate-700">
            💡 营养师建议：{result.summaryTip}
          </p>

          {/* Actual Eaten Grams Scaler */}
          <div className="rounded-xl bg-violet-50/60 border border-violet-200/70 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="eaten-grams-input" className="text-xs font-semibold text-violet-900">
                我实际吃掉了多少克？
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  id="eaten-grams-input"
                  type="number"
                  min={1}
                  max={2000}
                  step={1}
                  value={eatenGramsInput}
                  onChange={(e) => setEatenGramsInput(e.target.value)}
                  className="w-24 rounded-lg border border-violet-300 bg-white px-2.5 py-1 text-right text-sm font-bold text-violet-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-violet-500/20"
                />
                <span className="text-xs font-semibold text-violet-800">g</span>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[
                { label: `半份 (${Math.round((result.servingGrams || 100) / 2)}g)`, g: Math.round((result.servingGrams || 100) / 2) },
                { label: `1份 (${Math.round(result.servingGrams || 100)}g)`, g: Math.round(result.servingGrams || 100) },
                { label: '30g', g: 30 },
                { label: '50g', g: 50 },
                { label: '100g', g: 100 }
              ].map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  onClick={() => setEatenGramsInput(String(Math.max(1, chip.g)))}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold tabular-nums transition cursor-pointer ${
                    eatenGrams === Math.max(1, chip.g)
                      ? 'bg-violet-600 text-white'
                      : 'bg-white text-slate-600 border border-violet-200/80 hover:bg-violet-100/60'
                  }`}
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </div>

          {/* Scaled Nutrition Grid */}
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center tabular-nums">
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-2">
              <div className="text-[11px] text-slate-500">实吃热量</div>
              <div className="text-sm font-bold text-slate-900">{scaled.calories} kcal</div>
            </div>
            <div className="rounded-xl bg-emerald-50/50 border border-emerald-200/70 p-2">
              <div className="text-[11px] text-emerald-700">蛋白质</div>
              <div className="text-sm font-bold text-emerald-900">{scaled.proteinG} g</div>
            </div>
            <div className="rounded-xl bg-amber-50/50 border border-amber-200/70 p-2">
              <div className="text-[11px] text-amber-700">碳水</div>
              <div className="text-sm font-bold text-amber-900">{scaled.carbsG} g</div>
            </div>
            <div className="rounded-xl bg-rose-50/50 border border-rose-200/70 p-2">
              <div className="text-[11px] text-rose-700">脂肪</div>
              <div className="text-sm font-bold text-rose-900">{scaled.fatG} g</div>
            </div>
            <div className="rounded-xl bg-lime-50/50 border border-lime-200/70 p-2">
              <div className="text-[11px] text-lime-700">膳食纤维</div>
              <div className="text-sm font-bold text-lime-900">{scaled.fiberG} g</div>
            </div>
            <div className="rounded-xl bg-indigo-50/50 border border-indigo-200/70 p-2">
              <div className="text-[11px] text-indigo-700">
                钠 (≈{sodiumToSaltGrams(scaled.sodiumMg)}g盐)
              </div>
              <div className="text-sm font-bold text-indigo-900">{scaled.sodiumMg} mg</div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={saveToFavorites}
                onChange={(e) => setSaveToFavorites(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 accent-violet-600"
              />
              <Star className="h-3.5 w-3.5 text-amber-500" />
              同时收藏到我的常吃
            </label>

            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 px-5 py-2.5 text-sm font-semibold text-white shadow-sm shadow-emerald-600/20 transition cursor-pointer"
            >
              <Check className="h-4 w-4" />
              {saving ? '正在保存...' : `记入账单 (${scaled.calories} kcal)`}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
