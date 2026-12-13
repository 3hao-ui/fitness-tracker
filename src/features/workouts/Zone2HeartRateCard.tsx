import { HeartPulse, ShieldCheck } from 'lucide-react';
import { calculateHeartRateZones } from '../../domain/workoutAnalytics';

export interface Zone2HeartRateCardProps {
  age: number;
}

export function Zone2HeartRateCard({ age }: Zone2HeartRateCardProps) {
  const guide = calculateHeartRateZones(age);

  return (
    <section className="rounded-2xl bg-gradient-to-br from-emerald-50/90 via-white to-teal-50/70 border border-emerald-200/80 shadow-sm p-4 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 shrink-0">
            <HeartPulse className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-xs sm:text-sm font-bold text-slate-900">
              Zone 2 黄金燃脂心率区间
            </h2>
            <p className="text-[11px] text-slate-500 tabular-nums">
              按你的年龄 {guide.age} 岁估算 · 预估最大心率 {guide.hrMax} bpm
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 tabular-nums">
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-3 py-1 text-xs font-bold text-white shadow-sm shadow-emerald-600/20">
            Zone 2: {guide.zone2MinBpm} ~ {guide.zone2MaxBpm} bpm
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-teal-200 bg-teal-50 px-2.5 py-1 text-[11px] font-semibold text-teal-800">
            <ShieldCheck className="h-3.5 w-3.5 text-teal-600 shrink-0" />
            防掉肌上限 ≤ {guide.muscleSparingCapBpm} bpm
          </span>
        </div>
      </div>

      <p className="text-[11px] sm:text-xs text-slate-600 leading-relaxed">
        💡 IFBB 备赛最常用「坡度 10~12% 爬坡快走」将心率稳在{' '}
        <span className="font-semibold text-emerald-800 tabular-nums">
          {guide.zone2MinBpm}~{guide.zone2MaxBpm} bpm
        </span>{' '}
        （60%~70% HRmax）：脂肪供能占比最高、膝踝冲击与皮质醇压力低，不抢占力量恢复资源（体感自测：微喘但能完整说出短句）。
      </p>
    </section>
  );
}
