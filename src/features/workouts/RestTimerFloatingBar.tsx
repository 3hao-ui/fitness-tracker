import { useEffect, useRef, useState } from 'react';
import { BellRing, Minus, Plus, Timer, X } from 'lucide-react';

export interface ActiveRestTimer {
  endTimeMs: number;
  totalSeconds: number;
  label: string;
}

export interface RestTimerFloatingBarProps {
  timer: ActiveRestTimer | null;
  onSelectPreset: (seconds: number) => void;
  onAdjustSeconds: (deltaSeconds: number) => void;
  onDismiss: () => void;
}

const PRESET_SECONDS = [60, 90, 120, 180] as const;

function formatMmSs(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function RestTimerFloatingBar({
  timer,
  onSelectPreset,
  onAdjustSeconds,
  onDismiss
}: RestTimerFloatingBarProps) {
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const vibratedEndTimeRef = useRef<number | null>(null);

  useEffect(() => {
    if (!timer) {
      setRemainingSeconds(0);
      return undefined;
    }

    const update = () => {
      const left = Math.max(0, Math.ceil((timer.endTimeMs - Date.now()) / 1000));
      setRemainingSeconds(left);
      if (left === 0 && vibratedEndTimeRef.current !== timer.endTimeMs) {
        vibratedEndTimeRef.current = timer.endTimeMs;
        try {
          if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
            navigator.vibrate([180, 80, 180]);
          }
        } catch {
          // Ignore vibration unsupported errors
        }
      }
    };

    update();
    const intervalId = window.setInterval(update, 250);
    return () => window.clearInterval(intervalId);
  }, [timer]);

  if (!timer) return null;

  const isFinished = remainingSeconds <= 0;
  const safeTotal = Math.max(1, timer.totalSeconds);
  const progressPercent = isFinished
    ? 100
    : Math.min(100, Math.max(0, Math.round(((safeTotal - remainingSeconds) / safeTotal) * 100)));

  return (
    <div
      role="timer"
      aria-live="polite"
      className={`fixed bottom-[4.75rem] md:bottom-6 inset-x-3 md:inset-x-auto md:right-6 md:w-[390px] z-30 rounded-2xl border p-3.5 shadow-xl transition-colors ${
        isFinished
          ? 'bg-emerald-700 border-emerald-500 text-white shadow-emerald-900/25'
          : 'bg-slate-900/95 border-slate-700 text-white shadow-slate-950/30 backdrop-blur'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`flex h-9 w-9 items-center justify-center rounded-xl shrink-0 ${
              isFinished ? 'bg-white/20 text-white' : 'bg-violet-500/25 text-violet-300'
            }`}
          >
            {isFinished ? (
              <BellRing className="h-4.5 w-4.5 animate-bounce" />
            ) : (
              <Timer className="h-4.5 w-4.5" />
            )}
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-white/75 truncate">
              {timer.label || '组间休息倒计时'}
            </div>
            <div className="text-lg sm:text-xl font-extrabold tracking-tight tabular-nums leading-tight">
              {isFinished ? '休息结束！准备下一组' : formatMmSs(remainingSeconds)}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onDismiss}
          aria-label="跳过组间休息"
          className="inline-flex items-center gap-1 rounded-lg bg-white/10 hover:bg-white/20 px-2.5 py-1.5 text-xs font-semibold text-white/90 transition cursor-pointer shrink-0"
        >
          <X className="h-3.5 w-3.5" />
          <span>{isFinished ? '关闭' : '跳过'}</span>
        </button>
      </div>

      {/* Progress Bar */}
      <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-white/15">
        <div
          className={`h-full rounded-full transition-all duration-200 ${
            isFinished ? 'bg-white' : 'bg-violet-400'
          }`}
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      {/* Controls Row */}
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex items-center gap-1">
          {PRESET_SECONDS.map((sec) => (
            <button
              key={sec}
              type="button"
              onClick={() => onSelectPreset(sec)}
              className={`rounded-lg px-2 py-1 text-[11px] font-semibold tabular-nums transition cursor-pointer ${
                timer.totalSeconds === sec && !isFinished
                  ? 'bg-violet-500 text-white'
                  : 'bg-white/10 text-white/80 hover:bg-white/20'
              }`}
            >
              {sec}s
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 tabular-nums">
          <button
            type="button"
            onClick={() => onAdjustSeconds(-15)}
            aria-label="减少15秒"
            className="inline-flex items-center gap-0.5 rounded-lg bg-white/10 hover:bg-white/20 px-2 py-1 text-[11px] font-semibold text-white transition cursor-pointer"
          >
            <Minus className="h-3 w-3" />
            15s
          </button>
          <button
            type="button"
            onClick={() => onAdjustSeconds(15)}
            aria-label="增加15秒"
            className="inline-flex items-center gap-0.5 rounded-lg bg-white/10 hover:bg-white/20 px-2 py-1 text-[11px] font-semibold text-white transition cursor-pointer"
          >
            <Plus className="h-3 w-3" />
            15s
          </button>
        </div>
      </div>
    </div>
  );
}
