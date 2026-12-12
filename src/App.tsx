import { useEffect, useState, type ComponentType } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Cloud,
  Dumbbell,
  Flame,
  LayoutDashboard,
  RefreshCw,
  Sparkles,
  Utensils
} from 'lucide-react';
import { profileRepo } from './db/database';
import { DashboardPage } from './features/dashboard/DashboardPage';
import { MealsPage } from './features/meals/MealsPage';
import { ProfileSetupModal } from './features/onboarding/ProfileSetupModal';
import { WorkoutsPage } from './features/workouts/WorkoutsPage';
import { hasValidAiKey, useSettingsStore } from './settings/settingsStore';
import { isSyncConfigured, syncAllTables } from './sync/supabaseSync';
import { formatDisplayDate, getTodayDateStr } from './utils/date';

export type AppTab = 'dashboard' | 'meals' | 'workouts' | 'coach';

interface NavItem {
  id: AppTab;
  label: string;
  mobileLabel: string;
  icon: ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: '今日看板', mobileLabel: '看板', icon: LayoutDashboard },
  { id: 'meals', label: '记饮食', mobileLabel: '记饮食', icon: Utensils },
  { id: 'workouts', label: '记运动', mobileLabel: '记运动', icon: Dumbbell },
  { id: 'coach', label: 'AI 教练与设置', mobileLabel: 'AI与设置', icon: Sparkles }
];

interface PlaceholderSectionProps {
  title: string;
  description: string;
  selectedDate: string;
  onBackToDashboard: () => void;
}

function PlaceholderSection({
  title,
  description,
  selectedDate,
  onBackToDashboard
}: PlaceholderSectionProps) {
  return (
    <div className="rounded-2xl bg-white border border-slate-200/70 shadow-sm p-6 sm:p-8 text-center space-y-3">
      <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700 tabular-nums">
        当前日期：{formatDisplayDate(selectedDate)}
      </div>
      <h2 className="text-lg sm:text-xl font-bold text-slate-900">{title}</h2>
      <p className="text-sm text-slate-500 max-w-md mx-auto">{description}</p>
      <div className="pt-2">
        <button
          type="button"
          onClick={onBackToDashboard}
          className="rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-2 text-sm font-semibold text-white transition cursor-pointer"
        >
          返回今日看板
        </button>
      </div>
    </div>
  );
}

export function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('dashboard');
  const [coachInitialSubTab, setCoachInitialSubTab] = useState<'chat' | 'settings'>('chat');
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayDateStr());
  const [syncing, setSyncing] = useState(false);
  const [syncNotice, setSyncNotice] = useState<{ text: string; isError: boolean } | null>(null);

  const settings = useSettingsStore((state) => state.settings);
  const aiReady = hasValidAiKey(settings.ai);
  const syncReady = isSyncConfigured(settings.sync);

  // Return null when not found so undefined strictly represents loading state
  const profile = useLiveQuery(async () => (await profileRepo.get()) ?? null, []);

  useEffect(() => {
    if (!syncNotice) return undefined;
    const timer = window.setTimeout(() => setSyncNotice(null), 3500);
    return () => window.clearTimeout(timer);
  }, [syncNotice]);

  const handleNavigate = (tab: AppTab, subAction?: string) => {
    if (tab === 'coach') {
      setCoachInitialSubTab(subAction === 'settings' ? 'settings' : 'chat');
    }
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleQuickSync = async () => {
    if (syncing || !syncReady) return;
    try {
      setSyncing(true);
      setSyncNotice(null);
      const result = await syncAllTables();
      setSyncNotice({
        text: `同步完成：上传 ${result.pushed} 条，拉取 ${result.pulled} 条`,
        isError: false
      });
    } catch (error) {
      setSyncNotice({
        text: error instanceof Error ? error.message : '云端同步失败',
        isError: true
      });
    } finally {
      setSyncing(false);
    }
  };

  if (profile === undefined) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-3 text-slate-500">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-md shadow-emerald-600/20">
          <Flame className="h-6 w-6 animate-pulse" />
        </div>
        <p className="text-sm font-medium">正在加载本地热量账本...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 overflow-x-clip">
      {/* First-launch offline profile setup wizard */}
      {profile === null && <ProfileSetupModal />}

      {/* Desktop Left Sidebar */}
      <aside className="hidden md:flex md:flex-col md:fixed md:inset-y-0 md:left-0 md:w-64 bg-white border-r border-slate-200/80 z-30">
        {/* Brand */}
        <div className="px-5 py-5 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-sm shadow-emerald-600/20 shrink-0">
              <Flame className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="text-base font-bold tracking-tight text-slate-900 truncate">
                热量账本 · CaliFit
              </div>
              <div className="text-xs text-slate-500">本地优先 · 营养与运动</div>
            </div>
          </div>
        </div>

        {/* Nav Links */}
        <nav className="flex-1 px-3 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition cursor-pointer ${
                  active
                    ? 'bg-emerald-50 text-emerald-700 font-semibold'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${active ? 'text-emerald-600' : 'text-slate-400'}`}
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Bottom Status & Sync Area */}
        <div className="p-3.5 border-t border-slate-100 space-y-2.5">
          <button
            type="button"
            onClick={() => handleNavigate('coach', 'settings')}
            className={`w-full flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-medium transition cursor-pointer ${
              aiReady
                ? 'border-emerald-200/80 bg-emerald-50/70 text-emerald-800 hover:bg-emerald-50'
                : 'border-slate-200/80 bg-slate-50 text-slate-600 hover:bg-slate-100/80'
            }`}
          >
            <span className="inline-flex items-center gap-2">
              <span
                className={`h-2 w-2 rounded-full ${aiReady ? 'bg-emerald-500' : 'bg-slate-400'}`}
              />
              {aiReady ? 'AI 已就绪' : '纯离线可用'}
            </span>
            <span className="text-[11px] opacity-75">{aiReady ? '已配置' : '去配置'}</span>
          </button>

          {syncReady && (
            <button
              type="button"
              onClick={() => void handleQuickSync()}
              disabled={syncing}
              className="w-full flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-60 px-3 py-2 text-xs font-semibold text-slate-700 transition cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 text-sky-600 ${syncing ? 'animate-spin' : ''}`} />
              <span>{syncing ? '正在云端同步...' : '一键云端同步'}</span>
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Sticky Top Header */}
      <header className="md:hidden sticky top-0 z-30 pt-safe bg-white/95 backdrop-blur border-b border-slate-200/70">
        <div className="flex items-center justify-between gap-2 px-4 py-3">
          <div className="flex items-center gap-2 min-w-0">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-sm shrink-0">
              <Flame className="h-4 w-4" />
            </div>
            <span className="text-sm font-bold tracking-tight text-slate-900 truncate">
              热量账本 · CaliFit
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => handleNavigate('coach', 'settings')}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                aiReady
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border-slate-200 bg-slate-50 text-slate-600'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${aiReady ? 'bg-emerald-500' : 'bg-slate-400'}`}
              />
              {aiReady ? 'AI 已就绪' : '纯离线可用'}
            </button>

            {syncReady && (
              <button
                type="button"
                onClick={() => void handleQuickSync()}
                disabled={syncing}
                aria-label="一键云端同步"
                className="flex h-7 w-7 items-center justify-center rounded-full border border-slate-200 bg-white text-sky-600 disabled:opacity-60"
              >
                <Cloud className={`h-3.5 w-3.5 ${syncing ? 'animate-pulse' : ''}`} />
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <div className="md:pl-64">
        <main className="mx-auto max-w-5xl px-3.5 sm:px-6 py-4 sm:py-6 pb-24 md:pb-8">
          {syncNotice && (
            <div
              className={`mb-4 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                syncNotice.isError
                  ? 'border-rose-200 bg-rose-50 text-rose-700'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-700'
              }`}
            >
              {syncNotice.text}
            </div>
          )}

          {profile && activeTab === 'dashboard' && (
            <DashboardPage
              selectedDate={selectedDate}
              onChangeDate={setSelectedDate}
              profile={profile}
              onNavigate={handleNavigate}
            />
          )}

          {profile && activeTab === 'meals' && (
            <MealsPage selectedDate={selectedDate} onNavigate={handleNavigate} />
          )}

          {profile && activeTab === 'workouts' && (
            <WorkoutsPage
              selectedDate={selectedDate}
              profile={profile}
              onNavigate={handleNavigate}
            />
          )}

          {profile && activeTab === 'coach' && (
            <PlaceholderSection
              title={coachInitialSubTab === 'settings' ? '系统与 AI 设置' : 'AI 教练与系统设置'}
              description="即将接入多模型 AI 密钥配置、个人目标调整、AI 私人营养教练对话与 Supabase 云端同步。"
              selectedDate={selectedDate}
              onBackToDashboard={() => handleNavigate('dashboard')}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom 4-Tab Navigation Bar */}
      <nav
        aria-label="主导航"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 pb-safe bg-white/95 backdrop-blur border-t border-slate-200/80"
      >
        <div className="grid grid-cols-4 px-1 py-1.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] font-medium transition ${
                  active ? 'text-emerald-600 font-semibold' : 'text-slate-500'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span>{item.mobileLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

export default App;
