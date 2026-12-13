import { useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  Eye,
  Loader2,
  Lock,
  Settings,
  Sparkles,
  Target
} from 'lucide-react';
import { assessPhysiqueWithAi } from '../../ai/aiClient';
import { wrapStoredDataUrlAsPhoto } from '../../ai/imageCompressor';
import type { AiPhysiqueAssessmentResult } from '../../ai/schemas';
import { hasValidAiKey, useSettingsStore } from '../../settings/settingsStore';
import type { BodyMeasurementLog, PhysiquePose, UserProfile } from '../../types/models';

export interface PhysiqueAiAssessorPanelProps {
  selectedDate: string;
  profile: UserProfile;
  todayMeasurement?: BodyMeasurementLog;
  latestPhotoEntry?: BodyMeasurementLog;
  leftEntry?: BodyMeasurementLog;
  rightEntry?: BodyMeasurementLog;
  comparePose: PhysiquePose;
  onOpenSettings?: () => void;
}

const POSE_LABELS: Record<PhysiquePose, string> = {
  front: '正面 Front',
  side: '侧面 Side',
  back: '背面 Back'
};

function formatMetricsSummary(entry?: BodyMeasurementLog): string {
  if (!entry) return '暂无软尺围度数据';
  const parts: string[] = [];
  if (entry.weightKg) parts.push(`体重 ${entry.weightKg}kg`);
  if (entry.waistCm > 0) parts.push(`腰围 ${entry.waistCm}cm`);
  if (entry.neckCm > 0) parts.push(`颈围 ${entry.neckCm}cm`);
  if (entry.bodyFatPercent !== undefined) parts.push(`美国海军体脂率 ${entry.bodyFatPercent}%`);
  if (entry.normalizedFfmi !== undefined) parts.push(`标化 FFMI ${entry.normalizedFfmi}`);
  return parts.length > 0 ? parts.join('，') : '暂无软尺围度数据';
}

export function PhysiqueAiAssessorPanel({
  profile,
  todayMeasurement,
  latestPhotoEntry,
  leftEntry,
  rightEntry,
  comparePose,
  onOpenSettings
}: PhysiqueAiAssessorPanelProps) {
  const settings = useSettingsStore((state) => state.settings);
  const aiReady = hasValidAiKey(settings.ai);
  const supportsVision = settings.ai.visionModel.trim().length > 0;

  const [assessingMode, setAssessingMode] = useState<'single' | 'compare' | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [result, setResult] = useState<AiPhysiqueAssessmentResult | null>(null);
  const [resultHeadline, setResultHeadline] = useState<string>('');

  const primaryEntry =
    todayMeasurement?.localPhotos && Object.keys(todayMeasurement.localPhotos).length > 0
      ? todayMeasurement
      : latestPhotoEntry;

  const primaryPoses = primaryEntry?.localPhotos
    ? (['front', 'side', 'back'] as PhysiquePose[]).filter((pose) =>
        Boolean(primaryEntry.localPhotos?.[pose])
      )
    : [];

  const canCompare = Boolean(
    leftEntry &&
      rightEntry &&
      leftEntry.date !== rightEntry.date &&
      leftEntry.localPhotos?.[comparePose] &&
      rightEntry.localPhotos?.[comparePose]
  );

  const handleAssessSingle = async () => {
    if (!primaryEntry || primaryPoses.length === 0 || assessingMode !== null) return;
    try {
      setAssessingMode('single');
      setErrorMessage(null);
      const photos = primaryPoses.map((pose) =>
        wrapStoredDataUrlAsPhoto(primaryEntry.localPhotos![pose]!)
      );
      const photoLabels = primaryPoses.map(
        (pose) => `${primaryEntry.date} ${POSE_LABELS[pose]}`
      );
      const res = await assessPhysiqueWithAi(settings.ai, {
        mode: 'single',
        gender: profile.gender,
        heightCm: profile.heightCm,
        activePhaseTitle: profile.activePhase?.title,
        primaryDate: primaryEntry.date,
        primaryMetricsText: formatMetricsSummary(primaryEntry),
        photos,
        photoLabels
      });
      setResult(res);
      setResultHeadline(`${primaryEntry.date} 单日多角度体态评估`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'AI 视觉体态评估失败，请重试');
    } finally {
      setAssessingMode(null);
    }
  };

  const handleAssessCompare = async () => {
    if (!canCompare || !leftEntry || !rightEntry || assessingMode !== null) return;
    try {
      setAssessingMode('compare');
      setErrorMessage(null);
      const photos = [
        wrapStoredDataUrlAsPhoto(leftEntry.localPhotos![comparePose]!),
        wrapStoredDataUrlAsPhoto(rightEntry.localPhotos![comparePose]!)
      ];
      const photoLabels = [
        `起点 ${leftEntry.date} ${POSE_LABELS[comparePose]}`,
        `终点 ${rightEntry.date} ${POSE_LABELS[comparePose]}`
      ];
      const res = await assessPhysiqueWithAi(settings.ai, {
        mode: 'compare',
        gender: profile.gender,
        heightCm: profile.heightCm,
        activePhaseTitle: profile.activePhase?.title,
        primaryDate: leftEntry.date,
        primaryMetricsText: formatMetricsSummary(leftEntry),
        compareDate: rightEntry.date,
        compareMetricsText: formatMetricsSummary(rightEntry),
        photos,
        photoLabels
      });
      setResult(res);
      setResultHeadline(`${leftEntry.date} → ${rightEntry.date} 双日期体态蜕变对比`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'AI 双日期对比评估失败，请重试');
    } finally {
      setAssessingMode(null);
    }
  };

  return (
    <div className="rounded-xl border border-teal-200/80 bg-gradient-to-br from-teal-50/60 via-white to-emerald-50/40 p-3.5 sm:p-4 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-teal-100 text-teal-700 shrink-0">
            <Eye className="h-4 w-4" />
          </div>
          <div>
            <h4 className="text-xs sm:text-sm font-bold text-slate-900">
              AI 端到端隐私视觉体态评估（可选触发）
            </h4>
            <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
              结合软尺海军体脂率与局部照片，评估腹肌显露度、视觉体脂校准、肩腰比与前后蜕变
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200/80 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 shrink-0">
          <Lock className="h-3 w-3" />
          仅点击时点对点发往你自己的视觉模型
        </span>
      </div>

      {/* Model Readiness & Vision Guard */}
      {!aiReady ? (
        <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <span className="text-xs text-slate-600">
            配置支持看图的 AI API Key（如通义千问 Qwen-VL 或 Google Gemini）后，即可按需解锁视觉体态与对称性诊断。
          </span>
          {onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="shrink-0 inline-flex items-center justify-center gap-1 rounded-xl bg-teal-600 hover:bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white transition cursor-pointer"
            >
              <Settings className="h-3.5 w-3.5" />
              去配置视觉模型
            </button>
          )}
        </div>
      ) : !supportsVision ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50/90 px-3.5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-start gap-2 text-xs text-amber-900 leading-relaxed">
            <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
            <span>
              当前配置的是纯文本模型（<strong>{settings.ai.presetName}</strong>），无法读取照片。前往设置切换为{' '}
              <strong>通义千问 Qwen-VL</strong> 或 <strong>Google Gemini</strong> 即可开启视觉体态评估！
            </span>
          </div>
          {onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="shrink-0 inline-flex items-center justify-center gap-1 rounded-xl bg-amber-600 hover:bg-amber-700 px-3 py-1.5 text-xs font-semibold text-white transition cursor-pointer"
            >
              <Settings className="h-3.5 w-3.5" />
              切换视觉模型
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-2.5">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <button
              type="button"
              disabled={!primaryEntry || primaryPoses.length === 0 || assessingMode !== null}
              onClick={() => void handleAssessSingle()}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:bg-slate-200 disabled:text-slate-400 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition cursor-pointer disabled:cursor-not-allowed"
            >
              {assessingMode === 'single' ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  正在视觉校准体脂与线条...
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5" />
                  {primaryEntry
                    ? `AI 评估 ${primaryEntry.date} 体态 (${primaryPoses.length}张)`
                    : '请先在上方上传至少 1 张形体照'}
                </>
              )}
            </button>

            <button
              type="button"
              disabled={!canCompare || assessingMode !== null}
              onClick={() => void handleAssessCompare()}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-teal-300 bg-white hover:bg-teal-50 disabled:opacity-50 px-3.5 py-2 text-xs font-semibold text-teal-800 transition cursor-pointer disabled:cursor-not-allowed"
            >
              {assessingMode === 'compare' ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  正在对比前后蜕变...
                </>
              ) : (
                <>
                  <ArrowLeftRight className="h-3.5 w-3.5" />
                  {canCompare && leftEntry && rightEntry
                    ? `AI 双日期对比 (${leftEntry.date} → ${rightEntry.date})`
                    : '双日期对比（需2天同角度照）'}
                </>
              )}
            </button>
          </div>
          <p className="text-[11px] text-slate-500">
            当前视觉模型：{settings.ai.visionModel} · 照片仅本地保存，云同步自动剥离
          </p>
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Structured Assessment Report */}
      {result && (
        <div className="rounded-xl border border-teal-200 bg-white p-3.5 space-y-3 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-teal-900">📊 {resultHeadline}</span>
            <span className="rounded-full bg-teal-50 border border-teal-200 px-2.5 py-0.5 text-[11px] font-bold text-teal-800">
              {result.estimatedBodyFatRange}
            </span>
          </div>

          <div className="rounded-lg bg-slate-50 border border-slate-200/70 px-3 py-2 text-xs text-slate-800 leading-relaxed">
            <strong>腹肌 / 线条显露度：</strong>
            {result.abDefinitionStatus}
          </div>

          {result.recompComparisonNote && (
            <div className="rounded-lg bg-emerald-50/70 border border-emerald-200/70 px-3 py-2 text-xs text-emerald-900 leading-relaxed">
              <strong>前后蜕变对比：</strong>
              {result.recompComparisonNote}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {result.strengths.length > 0 && (
              <div className="rounded-lg bg-emerald-50/50 border border-emerald-200/60 p-2.5 space-y-1">
                <div className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-800">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  优势比例与亮点
                </div>
                <ul className="space-y-0.5 text-xs text-emerald-900 list-disc pl-4">
                  {result.strengths.map((s, idx) => (
                    <li key={idx}>{s}</li>
                  ))}
                </ul>
              </div>
            )}

            {result.weakPoints.length > 0 && (
              <div className="rounded-lg bg-amber-50/50 border border-amber-200/60 p-2.5 space-y-1">
                <div className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-800">
                  <Target className="h-3.5 w-3.5" />
                  对称性与待补强部位
                </div>
                <ul className="space-y-0.5 text-xs text-amber-900 list-disc pl-4">
                  {result.weakPoints.map((w, idx) => (
                    <li key={idx}>{w}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <div className="space-y-1">
            <div className="text-[11px] font-bold text-slate-700">🎯 下阶段训练与饮食行动方案：</div>
            <ul className="space-y-1 text-xs text-slate-700 list-decimal pl-4">
              {result.nextActionPlan.map((step, idx) => (
                <li key={idx}>{step}</li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
