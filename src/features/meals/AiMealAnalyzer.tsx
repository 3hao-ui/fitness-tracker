import { useRef, useState, type ChangeEvent } from 'react';
import { Capacitor } from '@capacitor/core';
import {
  AlertCircle,
  BookOpen,
  Camera,
  Check,
  Crosshair,
  ImagePlus,
  Loader2,
  MessageSquarePlus,
  RotateCcw,
  ScanBarcode,
  Settings,
  Sparkles,
  Star,
  X
} from 'lucide-react';
import { analyzeMealWithAi, refineMealWithAi } from '../../ai/aiClient';
import {
  compressDataUrl,
  compressImageFile,
  type CompressedMealPhoto
} from '../../ai/imageCompressor';
import type { AiMealResult } from '../../ai/schemas';
import { favoriteRepo, mealRepo } from '../../db/database';
import { sodiumToSaltGrams } from '../../domain/energy';
import { PRESET_FOODS } from '../../domain/presetFoods';
import { hasValidAiKey, useSettingsStore } from '../../settings/settingsStore';
import type { MealType, UserProfile, WorkoutTimingTag } from '../../types/models';
import { MenuSniperPanel } from './MenuSniperPanel';
import { NutritionLabelScannerPanel } from './NutritionLabelScannerPanel';

export interface AiMealAnalyzerProps {
  selectedDate: string;
  profile: UserProfile;
  mealType: MealType;
  timingTag?: WorkoutTimingTag;
  onSaved: (toast: string) => void;
  onSwitchToLibrary: () => void;
  onOpenSettings: () => void;
}

type AiMealSubMode = 'dish' | 'label' | 'sniper';

const QUICK_MULTIPLIERS = [0.5, 0.75, 1, 1.5, 2] as const;
const QUICK_REFINEMENTS = [
  '空气炸锅0油做的',
  '其实只吃了一半',
  '去皮吃的',
  '少油少盐自己炒的',
  '外卖重油重盐'
] as const;

function roundOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

export function AiMealAnalyzer({
  selectedDate,
  profile,
  mealType,
  timingTag,
  onSaved,
  onSwitchToLibrary,
  onOpenSettings
}: AiMealAnalyzerProps) {
  const settings = useSettingsStore((state) => state.settings);
  const aiReady = hasValidAiKey(settings.ai);
  const supportsVision = settings.ai.visionModel.trim().length > 0;

  const [subMode, setSubMode] = useState<AiMealSubMode>('dish');
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  const [photo, setPhoto] = useState<CompressedMealPhoto | null>(null);
  const [compressingPhoto, setCompressingPhoto] = useState(false);
  const [description, setDescription] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Parsed AI result, conversational refinement & editable draft
  const [baseResult, setBaseResult] = useState<AiMealResult | null>(null);
  const [refineInput, setRefineInput] = useState('');
  const [refining, setRefining] = useState(false);
  const [refineError, setRefineError] = useState<string | null>(null);
  const [multiplier, setMultiplier] = useState(1);
  const [editTitle, setEditTitle] = useState('');
  const [editPortionNote, setEditPortionNote] = useState('');
  const [editCalories, setEditCalories] = useState(0);
  const [editProteinG, setEditProteinG] = useState(0);
  const [editCarbsG, setEditCarbsG] = useState(0);
  const [editFatG, setEditFatG] = useState(0);
  const [editFiberG, setEditFiberG] = useState(0);
  const [editSodiumMg, setEditSodiumMg] = useState(0);
  const [editPotassiumMg, setEditPotassiumMg] = useState(0);
  const [saveToFavorites, setSaveToFavorites] = useState(false);
  const [saving, setSaving] = useState(false);

  const applyMultiplierFromBase = (result: AiMealResult, nextMultiplier: number) => {
    setMultiplier(nextMultiplier);
    setEditCalories(Math.round(result.calories * nextMultiplier));
    setEditProteinG(roundOneDecimal(result.proteinG * nextMultiplier));
    setEditCarbsG(roundOneDecimal(result.carbsG * nextMultiplier));
    setEditFatG(roundOneDecimal(result.fatG * nextMultiplier));
    setEditFiberG(roundOneDecimal((result.fiberG ?? 0) * nextMultiplier));
    setEditSodiumMg(Math.round((result.sodiumMg ?? 0) * nextMultiplier));
    setEditPotassiumMg(Math.round((result.potassiumMg ?? 0) * nextMultiplier));
  };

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
        promptLabelHeader: '选择食物照片',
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
        setErrorMessage(msg || '调用相机或处理照片失败，请重试');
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

  const handleRemovePhoto = () => {
    setPhoto(null);
    if (cameraInputRef.current) cameraInputRef.current.value = '';
    if (galleryInputRef.current) galleryInputRef.current.value = '';
  };

  const handleAnalyze = async () => {
    if (analyzing) return;
    const trimmedDesc = description.trim();
    if (!trimmedDesc && !photo) {
      setErrorMessage('请上传食物照片，或输入一段自然语言餐食描述');
      return;
    }

    try {
      setAnalyzing(true);
      setErrorMessage(null);
      const result = await analyzeMealWithAi(settings.ai, {
        description: trimmedDesc,
        photo: photo ?? undefined
      });
      setBaseResult(result);
      setEditTitle(result.title);
      setEditPortionNote(result.portionNote);
      applyMultiplierFromBase(result, 1);
    } catch (err) {
      // Strictly preserve photo and description on failure so user never loses work
      setErrorMessage(
        err instanceof Error ? err.message : 'AI 识菜失败，请检查网络或配置后重试'
      );
    } finally {
      setAnalyzing(false);
    }
  };

  const handleRefine = async (instructionText: string) => {
    const trimmed = instructionText.trim();
    if (!baseResult || !trimmed || refining) return;
    try {
      setRefining(true);
      setRefineError(null);
      const refined = await refineMealWithAi(settings.ai, {
        previousResult: baseResult,
        instruction: trimmed,
        photo: photo ?? undefined
      });
      setBaseResult(refined);
      setEditTitle(refined.title);
      setEditPortionNote(refined.portionNote);
      applyMultiplierFromBase(refined, 1);
      setRefineInput('');
    } catch (err) {
      setRefineError(err instanceof Error ? err.message : '追问微调失败，请重试');
    } finally {
      setRefining(false);
    }
  };

  const handleConfirmSave = async () => {
    if (!baseResult || saving) return;

    const finalTitle = editTitle.trim() || baseResult.title;
    const baseNote = editPortionNote.trim() || baseResult.portionNote || '1份';
    const finalPortionNote =
      multiplier !== 1 && !baseNote.includes(`${multiplier}x`)
        ? `${baseNote} (${multiplier}x)`
        : baseNote;
    const finalCalories = Math.max(0, Math.round(editCalories));
    const finalProteinG = Math.max(0, roundOneDecimal(editProteinG));
    const finalCarbsG = Math.max(0, roundOneDecimal(editCarbsG));
    const finalFatG = Math.max(0, roundOneDecimal(editFatG));
    const finalFiberG = Math.max(0, roundOneDecimal(editFiberG));
    const finalSodiumMg = Math.max(0, Math.round(editSodiumMg));
    const finalPotassiumMg = Math.max(0, Math.round(editPotassiumMg));

    const scaledItems = baseResult.items.map((item) => ({
      ...item,
      calories: Math.round(item.calories * multiplier),
      proteinG: roundOneDecimal(item.proteinG * multiplier),
      carbsG: roundOneDecimal(item.carbsG * multiplier),
      fatG: roundOneDecimal(item.fatG * multiplier),
      fiberG: roundOneDecimal((item.fiberG ?? 0) * multiplier),
      sodiumMg: Math.round((item.sodiumMg ?? 0) * multiplier),
      potassiumMg: Math.round((item.potassiumMg ?? 0) * multiplier)
    }));

    try {
      setSaving(true);
      await mealRepo.add({
        date: selectedDate,
        mealType,
        timingTag,
        title: finalTitle,
        portionNote: finalPortionNote,
        calories: finalCalories,
        proteinG: finalProteinG,
        carbsG: finalCarbsG,
        fatG: finalFatG,
        fiberG: finalFiberG,
        sodiumMg: finalSodiumMg,
        potassiumMg: finalPotassiumMg,
        items: scaledItems,
        source: 'ai',
        localPhotoDataUrl: photo?.thumbDataUrl
      });

      if (saveToFavorites) {
        await favoriteRepo.add({
          name: finalTitle,
          defaultPortionDesc: finalPortionNote,
          calories: finalCalories,
          proteinG: finalProteinG,
          carbsG: finalCarbsG,
          fatG: finalFatG,
          fiberG: finalFiberG,
          sodiumMg: finalSodiumMg,
          potassiumMg: finalPotassiumMg,
          timingTag,
          items: scaledItems.length > 0 ? scaledItems : undefined
        });
      }

      setPhoto(null);
      setDescription('');
      setBaseResult(null);
      setMultiplier(1);
      setSaveToFavorites(false);
      setErrorMessage(null);
      onSaved(
        saveToFavorites
          ? `已记入「${finalTitle}」(${finalCalories} kcal) 并加入常吃`
          : `已记入「${finalTitle}」(${finalCalories} kcal)`
      );
    } finally {
      setSaving(false);
    }
  };

  if (!aiReady) {
    return (
      <div className="rounded-2xl bg-white border border-slate-200/70 shadow-sm p-5 sm:p-6">
        <div className="flex flex-col items-center text-center max-w-md mx-auto space-y-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
            <Sparkles className="h-6 w-6" />
          </div>
          <h3 className="text-base font-bold text-slate-900">
            AI 识菜 · 拍营养表查刺客 · 外卖点菜狙击手
          </h3>
          <p className="text-sm text-slate-500 leading-relaxed">
            配置你自己的 AI API Key（或导入亲友分享码）后，即可拍照/描述识菜并一句话追问微调、拍包装表自动换算千焦 (kJ→kcal) 揪出配料刺客，还能拍菜单按今日缺口狙击最优外卖点法。不配 Key 也能随时使用内置离线食物库。
          </p>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5 w-full pt-2">
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-emerald-600/20 transition cursor-pointer"
            >
              <Settings className="h-4 w-4" />
              前往设置配置 API Key
            </button>
            <button
              type="button"
              onClick={onSwitchToLibrary}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 px-4 py-2.5 text-sm font-semibold text-slate-700 transition cursor-pointer"
            >
              <BookOpen className="h-4 w-4 text-emerald-600" />
              先用内置 {PRESET_FOODS.length} 种离线食物库
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* 3 AI Sub-Modes Switcher */}
      <div
        role="tablist"
        aria-label="AI 饮食工具模式"
        className="grid grid-cols-3 gap-1.5 rounded-2xl bg-slate-100 border border-slate-200/80 p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={subMode === 'dish'}
          onClick={() => setSubMode('dish')}
          className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-xs font-semibold transition cursor-pointer ${
            subMode === 'dish'
              ? 'bg-white text-emerald-700 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Sparkles className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">拍饭菜识菜</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={subMode === 'label'}
          onClick={() => setSubMode('label')}
          className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-xs font-semibold transition cursor-pointer ${
            subMode === 'label'
              ? 'bg-white text-violet-700 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <ScanBarcode className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">扫营养表/查刺客</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={subMode === 'sniper'}
          onClick={() => setSubMode('sniper')}
          className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-xs font-semibold transition cursor-pointer ${
            subMode === 'sniper'
              ? 'bg-white text-amber-700 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Crosshair className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">外卖点菜狙击手</span>
        </button>
      </div>

      {subMode === 'label' && (
        <NutritionLabelScannerPanel
          selectedDate={selectedDate}
          mealType={mealType}
          timingTag={timingTag}
          onSaved={onSaved}
        />
      )}

      {subMode === 'sniper' && (
        <MenuSniperPanel
          selectedDate={selectedDate}
          profile={profile}
          mealType={mealType}
          timingTag={timingTag}
          onSaved={onSaved}
        />
      )}

      {subMode === 'dish' && (
        <>
      {/* Input Card */}
      <div className="rounded-2xl bg-white border border-slate-200/70 shadow-sm p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 shrink-0">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900">拍照或大白话描述这顿饭</h3>
              <p className="text-xs text-slate-500">
                当前模型：{settings.ai.presetName}
              </p>
            </div>
          </div>
          {!supportsVision && (
            <span className="rounded-full bg-amber-50 border border-amber-200/70 px-2.5 py-0.5 text-[11px] font-medium text-amber-700 shrink-0">
              仅纯文本模式
            </span>
          )}
        </div>

        {/* Photo Upload Area */}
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
            <div className="relative rounded-xl border border-slate-200 bg-slate-50 p-2.5 flex items-center gap-3">
              <img
                src={photo.thumbDataUrl}
                alt="待分析餐食照片"
                className="h-20 w-20 rounded-lg object-cover border border-slate-200 shrink-0"
              />
              <div className="min-w-0 flex-1 space-y-1">
                <div className="text-sm font-semibold text-slate-800">已选择餐食照片</div>
                <p className="text-xs text-slate-500">
                  已自动压缩至适合多模态识菜尺寸，建议搭配一句话补充份量或烹调用油。
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      if (Capacitor.isNativePlatform()) {
                        void handleNativePhotoCapture();
                      } else {
                        cameraInputRef.current?.click();
                      }
                    }}
                    className="rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 transition cursor-pointer"
                  >
                    重新选图
                  </button>
                  <button
                    type="button"
                    onClick={handleRemovePhoto}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 px-2.5 py-1 text-xs font-medium text-rose-700 transition cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                    移除照片
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-4">
              {Capacitor.isNativePlatform() ? (
                <button
                  type="button"
                  disabled={compressingPhoto}
                  onClick={() => void handleNativePhotoCapture()}
                  className="w-full flex flex-col items-center justify-center gap-1.5 py-2 text-slate-600 hover:text-emerald-700 transition cursor-pointer disabled:opacity-60"
                >
                  {compressingPhoto ? (
                    <Loader2 className="h-6 w-6 animate-spin text-emerald-600" />
                  ) : (
                    <Camera className="h-6 w-6 text-emerald-600" />
                  )}
                  <span className="text-sm font-semibold text-slate-800">
                    {compressingPhoto ? '正在压缩照片...' : '拍照或从相册上传食物照片'}
                  </span>
                  <span className="text-xs text-slate-500">
                    {supportsVision
                      ? '自动识别菜品、食材重量与隐形炒菜用油'
                      : '提示：当前模型不支持看图，请在设置中切换 Qwen-VL / Gemini'}
                  </span>
                </button>
              ) : (
                <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 text-left">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white border border-slate-200 text-emerald-600 shrink-0">
                      {compressingPhoto ? (
                        <Loader2 className="h-5 w-5 animate-spin" />
                      ) : (
                        <Camera className="h-5 w-5" />
                      )}
                    </div>
                    <div>
                      <div className="text-sm font-semibold text-slate-800">
                        {compressingPhoto ? '正在压缩照片...' : '上传食物照片（可选）'}
                      </div>
                      <p className="text-xs text-slate-500">
                        {supportsVision
                          ? '支持拍照或相册选图，与文字互补估算更准确'
                          : '当前模型仅支持纯文本，识图请前往设置切换视觉模型'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto">
                    <button
                      type="button"
                      disabled={compressingPhoto}
                      onClick={() => cameraInputRef.current?.click()}
                      className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 rounded-xl bg-white hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:text-emerald-700 transition cursor-pointer disabled:opacity-60"
                    >
                      <Camera className="h-3.5 w-3.5" />
                      拍照识菜
                    </button>
                    <button
                      type="button"
                      disabled={compressingPhoto}
                      onClick={() => galleryInputRef.current?.click()}
                      className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition cursor-pointer disabled:opacity-60"
                    >
                      <ImagePlus className="h-3.5 w-3.5" />
                      选相册
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Natural Language Textarea */}
        <div className="space-y-1.5">
          <label htmlFor="ai-meal-description" className="block text-xs font-medium text-slate-600">
            餐食自然语言描述（可补充份量、少油/外卖等细节）
          </label>
          <textarea
            id="ai-meal-description"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="例如：自己炒的一盘少油青椒肉丝，我吃了一半，配一小碗米饭"
            className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 resize-none"
          />
        </div>

        {/* Error Banner (preserves photo & description!) */}
        {errorMessage && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs text-rose-700"
          >
            <AlertCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
            <div className="flex-1 space-y-1">
              <div className="font-semibold">AI 分析未完成（已保留你的照片和描述）</div>
              <p className="leading-relaxed">{errorMessage}</p>
            </div>
          </div>
        )}

        {/* Submit Analyze Button */}
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={analyzing || compressingPhoto || (!description.trim() && !photo)}
            onClick={() => void handleAnalyze()}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 px-5 py-2.5 text-sm font-semibold text-white shadow-sm shadow-emerald-600/20 transition cursor-pointer disabled:cursor-not-allowed disabled:shadow-none"
          >
            {analyzing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                正在拆解食材与营养素...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                AI 拆解营养素
              </>
            )}
          </button>
        </div>
      </div>

      {/* Editable AI Result Preview Card */}
      {baseResult && (
        <div className="rounded-2xl bg-white border-2 border-emerald-200 shadow-sm p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                <Check className="h-3.5 w-3.5" />
                AI 拆解完成 · 可微调后入账
              </span>
            </div>
            <button
              type="button"
              onClick={() => setBaseResult(null)}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-700 transition cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              放弃结果
            </button>
          </div>

          {/* Editable Title & Portion Note */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-600">餐食名称</label>
              <input
                type="text"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm font-semibold text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-600">份量说明</label>
              <input
                type="text"
                value={editPortionNote}
                onChange={(e) => setEditPortionNote(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm text-slate-800 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>
          </div>

          {/* Portion Multiplier Slider (0.25x ~ 2.0x) */}
          <div className="rounded-xl bg-emerald-50/60 border border-emerald-200/70 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-emerald-900">分量倍率快速缩放</span>
              <span className="rounded-full bg-emerald-600 px-2.5 py-0.5 text-xs font-bold text-white tabular-nums">
                {multiplier.toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1')}x
              </span>
            </div>
            <input
              type="range"
              min={0.25}
              max={2}
              step={0.25}
              value={multiplier}
              onChange={(e) => applyMultiplierFromBase(baseResult, Number(e.target.value))}
              aria-label="分量倍率滑块"
              className="w-full accent-emerald-600 cursor-pointer"
            />
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              {QUICK_MULTIPLIERS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => applyMultiplierFromBase(baseResult, preset)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold tabular-nums transition cursor-pointer ${
                    multiplier === preset
                      ? 'bg-emerald-600 text-white'
                      : 'bg-white text-slate-600 border border-emerald-200/70 hover:bg-emerald-100/60'
                  }`}
                >
                  {preset}x
                </button>
              ))}
            </div>
          </div>

          {/* Upgrade 4: One-Sentence Conversational Refinement Bar */}
          <div className="rounded-xl bg-sky-50/70 border border-sky-200/80 p-3.5 space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-sky-900">
              <MessageSquarePlus className="h-3.5 w-3.5 text-sky-600 shrink-0" />
              <span>一句话追问纠偏（自动重算用油、份量与钠）</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_REFINEMENTS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  disabled={refining}
                  onClick={() => void handleRefine(chip)}
                  className="rounded-full border border-sky-200 bg-white hover:bg-sky-100/70 disabled:opacity-50 px-2.5 py-1 text-[11px] font-medium text-sky-800 transition cursor-pointer"
                >
                  {chip}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={refineInput}
                onChange={(e) => setRefineInput(e.target.value)}
                disabled={refining}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleRefine(refineInput);
                  }
                }}
                placeholder="例如：牛肉其实是150g生重，汤底没喝..."
                className="flex-1 rounded-xl border border-sky-200 bg-white px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20 disabled:opacity-60"
              />
              <button
                type="button"
                disabled={refining || !refineInput.trim()}
                onClick={() => void handleRefine(refineInput)}
                className="shrink-0 inline-flex items-center gap-1 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:bg-slate-200 disabled:text-slate-400 px-3 py-1.5 text-xs font-semibold text-white transition cursor-pointer"
              >
                {refining ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    重算中
                  </>
                ) : (
                  'AI 微调'
                )}
              </button>
            </div>
            {refineError && <p className="text-[11px] font-medium text-rose-600">{refineError}</p>}
          </div>

          {/* Editable Nutrition Numbers */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
              <label className="block text-[11px] font-medium text-slate-500">总热量 (kcal)</label>
              <input
                type="number"
                min={0}
                step={1}
                value={editCalories}
                onChange={(e) => setEditCalories(Math.max(0, Number(e.target.value) || 0))}
                className="mt-1 w-full bg-transparent text-base font-bold text-slate-900 tabular-nums focus:outline-none"
              />
            </div>
            <div className="rounded-xl border border-emerald-200/70 bg-emerald-50/40 p-2.5">
              <label className="block text-[11px] font-medium text-emerald-700">蛋白质 (g)</label>
              <input
                type="number"
                min={0}
                step={0.1}
                value={editProteinG}
                onChange={(e) => setEditProteinG(Math.max(0, Number(e.target.value) || 0))}
                className="mt-1 w-full bg-transparent text-base font-bold text-emerald-900 tabular-nums focus:outline-none"
              />
            </div>
            <div className="rounded-xl border border-amber-200/70 bg-amber-50/40 p-2.5">
              <label className="block text-[11px] font-medium text-amber-700">碳水 (g)</label>
              <input
                type="number"
                min={0}
                step={0.1}
                value={editCarbsG}
                onChange={(e) => setEditCarbsG(Math.max(0, Number(e.target.value) || 0))}
                className="mt-1 w-full bg-transparent text-base font-bold text-amber-900 tabular-nums focus:outline-none"
              />
            </div>
            <div className="rounded-xl border border-rose-200/70 bg-rose-50/40 p-2.5">
              <label className="block text-[11px] font-medium text-rose-700">脂肪 (g)</label>
              <input
                type="number"
                min={0}
                step={0.1}
                value={editFatG}
                onChange={(e) => setEditFatG(Math.max(0, Number(e.target.value) || 0))}
                className="mt-1 w-full bg-transparent text-base font-bold text-rose-900 tabular-nums focus:outline-none"
              />
            </div>
            <div className="rounded-xl border border-indigo-200/70 bg-indigo-50/40 p-2.5">
              <div className="flex items-center justify-between gap-1">
                <label className="block text-[11px] font-medium text-indigo-700">钠 (mg)</label>
                <span className="text-[10px] text-indigo-600 tabular-nums">
                  ≈{sodiumToSaltGrams(editSodiumMg)}g盐
                </span>
              </div>
              <input
                type="number"
                min={0}
                step={1}
                value={editSodiumMg}
                onChange={(e) => setEditSodiumMg(Math.max(0, Number(e.target.value) || 0))}
                className="mt-1 w-full bg-transparent text-base font-bold text-indigo-900 tabular-nums focus:outline-none"
              />
            </div>
            <div className="rounded-xl border border-teal-200/70 bg-teal-50/40 p-2.5">
              <label className="block text-[11px] font-medium text-teal-700">钾 (mg)</label>
              <input
                type="number"
                min={0}
                step={1}
                value={editPotassiumMg}
                onChange={(e) => setEditPotassiumMg(Math.max(0, Number(e.target.value) || 0))}
                className="mt-1 w-full bg-transparent text-base font-bold text-teal-900 tabular-nums focus:outline-none"
              />
            </div>
          </div>

          {/* Itemized Breakdown */}
          {baseResult.items.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-600">
                食材与烹调用油调料拆解明细（随倍率同步）
              </div>
              <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200/70 bg-slate-50/60 px-3">
                {baseResult.items.map((item, idx) => {
                  const scaledItemSodium = Math.round((item.sodiumMg ?? 0) * multiplier);
                  const scaledItemPotassium = Math.round((item.potassiumMg ?? 0) * multiplier);
                  return (
                    <li
                      key={`${item.name}-${idx}`}
                      className="py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <span className="font-semibold text-slate-800">{item.name}</span>
                        <span className="ml-1.5 text-slate-500">{item.amountDesc}</span>
                      </div>
                      <div className="shrink-0 text-right tabular-nums">
                        <span className="font-semibold text-slate-900">
                          {Math.round(item.calories * multiplier)} kcal
                        </span>
                        <span className="ml-2 text-[11px] text-slate-500 hidden sm:inline">
                          蛋{roundOneDecimal(item.proteinG * multiplier)} · 碳
                          {roundOneDecimal(item.carbsG * multiplier)} · 脂
                          {roundOneDecimal(item.fatG * multiplier)}
                        </span>
                        {scaledItemSodium > 0 && (
                          <span className="ml-2 text-[11px] font-medium text-indigo-600">
                            钠 {scaledItemSodium}mg
                          </span>
                        )}
                        {scaledItemPotassium > 0 && (
                          <span className="ml-2 text-[11px] font-medium text-teal-700">
                            钾 {scaledItemPotassium}mg
                          </span>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {/* Save to Favorites & Confirm */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={saveToFavorites}
                onChange={(e) => setSaveToFavorites(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 accent-emerald-600"
              />
              <Star className="h-3.5 w-3.5 text-amber-500" />
              同时收藏到我的常吃
            </label>

            <button
              type="button"
              disabled={saving}
              onClick={() => void handleConfirmSave()}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 px-5 py-2.5 text-sm font-semibold text-white shadow-sm shadow-emerald-600/20 transition cursor-pointer"
            >
              <Check className="h-4 w-4" />
              {saving ? '正在保存...' : '确认记入账单'}
            </button>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
}
