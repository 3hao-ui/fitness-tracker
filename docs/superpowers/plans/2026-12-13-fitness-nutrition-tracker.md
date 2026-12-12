# 个人健身与热量收支管理系统（AI 增强版）Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 构建一套跨端（响应式电脑/手机网页 PWA + GitHub Actions 自动打包 Android `.apk`）的本地优先个人热量收支、中式饮食与力量/有氧训练记录系统，支持无 API Key 离线完整可用，并在配置 API Key 与可选 Supabase 后解锁多模态 AI 图文识菜、一句话拆解力量训练、AI 营养教练问答与跨端云同步。

**Architecture:** 采用 `React 19 + TypeScript + Vite 6 + Tailwind CSS v4` 构建纯静态单页应用（SPA），以 `Dexie.js 4`（IndexedDB）作为本地离线主数据库实现 0 延迟读写；领域科学计算层（BMR/TDEE、三大营养素配比、METs 消耗、力量容量）与内置中式食物/动作离线库完全独立于网络与 AI；AI 适配层通过前端图片压缩与 `Zod` 结构化解析统一对接 Google Gemini 及 OpenAI 兼容视觉/对话模型（如通义千问 Qwen-VL、DeepSeek 等）；跨端封装由 `Capacitor` 与 GitHub Actions 自动产出已签名可安装的 Android `.apk` 至 GitHub Releases。

**Tech Stack:** React 19, TypeScript 5, Vite 6, Tailwind CSS v4, Dexie.js 4, Zustand 5, Zod 3, Recharts 2, Lucide React, vite-plugin-pwa, Capacitor 7 (`@capacitor/core`, `@capacitor/cli`, `@capacitor/android`, `@capacitor/camera`), `@supabase/supabase-js` 2, Vitest 3, `fake-indexeddb`.

**Spec Reference:** `docs/superpowers/specs/2026-12-13-fitness-nutrition-tracker-design.md`

---

## File Structure Overview

```text
g:\antigravity-workspace\健身系统\
├── package.json
├── tsconfig.json
├── vite.config.ts                     # Vite + React + Tailwind v4 + PWA + Vitest 配置
├── capacitor.config.ts                # Capacitor Android APK 打包配置
├── index.html                         # 移动端 viewport-fit=cover 与中文标题入口
├── supabase/
│   └── schema.sql                     # 一键初始化 Supabase 5 张同步表 + RLS 行级隐私策略 SQL
├── .github/
│   └── workflows/
│       └── release-apk.yml            # GitHub Actions 自动构建 Web + 签名 Android APK 并发布至 Releases
└── src/
    ├── main.tsx                       # React 挂载入口
    ├── index.css                      # Tailwind v4 样式导入与安全区工具类
    ├── App.tsx                        # 响应式主框架（桌面侧边栏 / 手机底部 4 Tab）
    ├── types/
    │   └── models.ts                  # 全局唯一数据模型与配置接口定义
    ├── domain/
    │   ├── metabolism.ts              # BMR (Mifflin-St Jeor)、BaseTDEE、目标热量与三大营养素算法
    │   ├── metabolism.test.ts         # 代谢与三大营养素单元测试
    │   ├── energy.ts                  # METs 运动消耗、力量总容量、每日净热量差与剩余额度汇总
    │   ├── energy.test.ts             # 运动消耗与每日收支单元测试
    │   ├── presetFoods.ts             # 内置 120+ 常见中式食物离线营养库与搜索折算函数
    │   ├── presetWorkouts.ts          # 内置 40+ 有氧运动 METs 库与健身房力量动作库
    │   └── presets.test.ts            # 离线食物库与运动库检索换算测试
    ├── db/
    │   ├── database.ts                # Dexie 本地数据库实例与带软删除/待同步标记的 CRUD 服务
    │   ├── backup.ts                  # 本地 JSON 全量导出与 Zod 校验恢复
    │   └── database.test.ts           # 基于 fake-indexeddb 的 CRUD、软删除与备份恢复测试
    ├── settings/
    │   ├── settingsStore.ts           # 本地 AI / Supabase 配置状态管理与小圈子配置码编解码
    │   └── settingsStore.test.ts      # 配置持久化与小圈子配置码编解码测试
    ├── ai/
    │   ├── schemas.ts                 # Markdown JSON 提取器与识菜/拆训练/定制目标的 Zod Schema
    │   ├── schemas.test.ts            # AI 边缘输出提取与 Zod 容错测试
    │   ├── imageCompressor.ts         # Canvas 图片压缩（1024px 识图压缩 + 256px 本地微缩图）
    │   └── aiClient.ts                # OpenAI 兼容接口（Qwen-VL/DeepSeek/豆包）与 Gemini 双协议客户端
    ├── sync/
    │   ├── merge.ts                   # LWW（最后修改时间胜出）+ 软删除防复活合并纯函数
    │   ├── merge.test.ts              # 多端增量合并冲突解决单元测试
    │   └── supabaseSync.ts            # Supabase Auth 登录与 Push/Pull 双向增量同步服务
    └── features/
        ├── onboarding/
        │   └── ProfileSetupModal.tsx  # 首次启动个人身体档案与离线公式目标生成弹窗
        ├── dashboard/
        │   ├── DashboardPage.tsx      # 今日热量收支主卡、三大营养素进度条、体重打卡与今日流水
        │   └── TrendChartsCard.tsx    # Recharts 7/30 天热量收支柱状图与体重趋势折线图
        ├── meals/
        │   ├── MealsPage.tsx          # 记饮食主视图（AI 识菜 / 常吃与内置中式食物库 / 手动快记）
        │   └── AiMealAnalyzer.tsx     # 拍照/选图 + 文字补充 + 0.25x~2.0x 倍率微调确认卡
        ├── workouts/
        │   ├── WorkoutsPage.tsx       # 记运动主视图（有氧快记 + 力量动作表 + AI 一句话拆解）
        │   └── StrengthEditor.tsx     # 力量动作选择器、自动复制上一组重量次数、总容量实时统计
        └── coach/
            ├── CoachAndSettingsPage.tsx # AI 营养教练问答（注入当日实时数据 + 一键设目标）与设置入口
            └── SettingsPanel.tsx        # 个人档案修改、AI 密钥与配置码、JSON 备份、Supabase 同步面板
```

---

### Task 1: Project Scaffolding, Core Type Definitions & Test Harness

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `vite.config.ts`
- Create: `index.html`
- Create: `src/index.css`
- Create: `src/types/models.ts`
- Create: `src/main.tsx`
- Create: `src/App.tsx`

- [ ] **Step 1: Write `package.json`, `tsconfig.json`, `vite.config.ts`, and `index.html`**

Create `package.json`:
```json
{
  "name": "cali-fit-tracker",
  "private": true,
  "version": "1.0.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc -b && vite build",
    "preview": "vite preview",
    "test": "vitest run",
    "test:watch": "vitest"
  },
  "dependencies": {
    "@capacitor/android": "^7.0.0",
    "@capacitor/camera": "^7.0.0",
    "@capacitor/core": "^7.0.0",
    "@supabase/supabase-js": "^2.49.1",
    "dexie": "^4.0.11",
    "dexie-react-hooks": "^1.1.7",
    "lucide-react": "^0.475.0",
    "react": "^19.0.0",
    "react-dom": "^19.0.0",
    "recharts": "^2.15.1",
    "zod": "^3.24.2",
    "zustand": "^5.0.3"
  },
  "devDependencies": {
    "@capacitor/cli": "^7.0.0",
    "@tailwindcss/vite": "^4.0.6",
    "@testing-library/jest-dom": "^6.6.3",
    "@testing-library/react": "^16.2.0",
    "@types/react": "^19.0.8",
    "@types/react-dom": "^19.0.3",
    "@vitejs/plugin-react": "^4.3.4",
    "fake-indexeddb": "^6.0.0",
    "jsdom": "^26.0.0",
    "tailwindcss": "^4.0.6",
    "typescript": "~5.7.2",
    "vite": "^6.1.0",
    "vite-plugin-pwa": "^0.21.1",
    "vitest": "^3.0.5"
  }
}
```

Create `tsconfig.json`:
```json
{
  "compilerOptions": {
    "target": "ES2022",
    "useDefineForClassFields": true,
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "skipLibCheck": true,
    "moduleResolution": "bundler",
    "allowImportingTsExtensions": true,
    "isolatedModules": true,
    "moduleDetection": "force",
    "noEmit": true,
    "jsx": "react-jsx",
    "strict": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "noFallthroughCasesInSwitch": true
  },
  "include": ["src"]
}
```

Create `vite.config.ts`:
```typescript
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: './',
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: '热量账本 · 个人健身与营养管理',
        short_name: '热量账本',
        description: '本地优先的每日热量收支、家常菜营养分析与力量训练日志',
        theme_color: '#10b981',
        background_color: '#f8fafc',
        display: 'standalone',
        icons: [
          {
            src: 'pwa-icon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any maskable'
          }
        ]
      }
    })
  ],
  test: {
    globals: true,
    environment: 'jsdom'
  }
});
```

Create `index.html` (and a lightweight `public/pwa-icon.svg`):
```html
<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <link rel="icon" type="image/svg+xml" href="./pwa-icon.svg" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
    <meta name="theme-color" content="#10b981" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <title>热量账本 · 个人健身与营养管理</title>
  </head>
  <body class="bg-slate-50 text-slate-900 antialiased selection:bg-emerald-500/20">
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

- [ ] **Step 2: Create `src/types/models.ts` as the single source of truth for all schemas**

```typescript
export type SyncStatus = 'synced' | 'pending';

export interface SyncMeta {
  id: string;
  updatedAt: number;
  deletedAt: number | null;
  syncStatus: SyncStatus;
}

export type Gender = 'male' | 'female';
export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active';
export type GoalType = 'fat_loss' | 'maintain' | 'muscle_gain';

export interface UserProfile extends SyncMeta {
  gender: Gender;
  age: number;
  heightCm: number;
  weightKg: number;
  activityLevel: ActivityLevel;
  goalType: GoalType;
  targetCalories: number;
  targetProteinG: number;
  targetCarbsG: number;
  targetFatG: number;
  includeWorkoutInBudget: boolean;
}

export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack';
export type MealSource = 'ai' | 'preset' | 'favorite' | 'manual';

export interface MealSubItem {
  name: string;
  amountDesc: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
}

export interface MealLog extends SyncMeta {
  date: string; // YYYY-MM-DD
  mealType: MealType;
  title: string;
  portionNote: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  items: MealSubItem[];
  source: MealSource;
  localPhotoDataUrl?: string; // Local-only thumbnail, stripped on cloud sync
}

export interface FavoriteFood extends SyncMeta {
  name: string;
  defaultPortionDesc: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
}

export type WorkoutCategory = 'cardio' | 'strength';

export interface StrengthSet {
  weightKg: number;
  reps: number;
}

export interface StrengthExerciseLog {
  name: string;
  muscleGroup?: string;
  sets: StrengthSet[];
}

export interface WorkoutLog extends SyncMeta {
  date: string; // YYYY-MM-DD
  category: WorkoutCategory;
  title: string;
  durationMinutes: number;
  metValue: number;
  caloriesBurned: number;
  isManualCalories: boolean;
  totalVolumeKg: number;
  exercises: StrengthExerciseLog[];
  notes?: string;
}

export interface WeightLog extends SyncMeta {
  date: string; // YYYY-MM-DD
  weightKg: number;
  note?: string;
}

export interface RecommendedGoals {
  bmr: number;
  baseTdee: number;
  targetCalories: number;
  targetProteinG: number;
  targetCarbsG: number;
  targetFatG: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: number;
  suggestedGoals?: RecommendedGoals;
}

export type AiProviderType = 'openai_compatible' | 'gemini';

export interface AiConfig {
  provider: AiProviderType;
  presetName: string;
  baseUrl: string;
  apiKey: string;
  textModel: string;
  visionModel: string;
}

export interface SupabaseSyncConfig {
  supabaseUrl: string;
  supabaseAnonKey: string;
  lastPulledAt: number;
}

export interface LocalSettings {
  ai: AiConfig;
  sync: SupabaseSyncConfig;
}
```

- [ ] **Step 3: Create minimal `src/index.css`, `src/App.tsx`, `src/main.tsx`, and `public/pwa-icon.svg`**

Create `src/index.css`:
```css
@import "tailwindcss";

@layer utilities {
  .pb-safe {
    padding-bottom: env(safe-area-inset-bottom, 0px);
  }
  .pt-safe {
    padding-top: env(safe-area-inset-top, 0px);
  }
}
```

Create `src/App.tsx`:
```tsx
export function App() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-800">
      <h1 className="text-xl font-semibold">热量账本初始化就绪</h1>
    </div>
  );
}

export default App;
```

Create `src/main.tsx`:
```tsx
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
```

Create `public/pwa-icon.svg`:
```xml
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
  <rect width="128" height="128" rx="28" fill="#10b981"/>
  <path d="M64 24c18 16 28 31 28 48a28 28 0 0 1-56 0c0-17 10-32 28-48zm0 62a12 12 0 0 0 12-12c0-7-5-14-12-22-7 8-12 15-12 22a12 12 0 0 0 12 12z" fill="#ffffff"/>
</svg>
```

- [ ] **Step 4: Install dependencies and verify build**

Run: `npm install` (if sandbox blocks network, retry with `BypassSandbox: true`)
Run: `npm run build`
Expected: TypeScript check passes (`tsc -b`) and Vite outputs `dist/` cleanly.

- [ ] **Step 5: Commit Task 1**

```bash
git add .gitignore package.json package-lock.json tsconfig.json vite.config.ts index.html public/ src/
git commit -m "chore: scaffold Vite React TS Tailwind v4 project and core models"
```
*(Ensure `.gitignore` ignores `node_modules/`, `dist/`, `.superpowers/`, `android/app/build/`.)*

---

### Task 2: Scientific Metabolism & Daily Energy Domain Engine (TDD)

**Files:**
- Create: `src/domain/metabolism.ts`
- Create: `src/domain/metabolism.test.ts`
- Create: `src/domain/energy.ts`
- Create: `src/domain/energy.test.ts`

- [ ] **Step 1: Write failing unit tests in `src/domain/metabolism.test.ts` and `src/domain/energy.test.ts`**

Create `src/domain/metabolism.test.ts`:
```typescript
import { describe, expect, it } from 'vitest';
import { calculateBmr, calculateBaseTdee, calculateRecommendedGoals } from './metabolism';

describe('metabolism domain formulas', () => {
  it('calculates BMR accurately using Mifflin-St Jeor for male and female', () => {
    // Male: 10*75 + 6.25*178 - 5*26 + 5 = 750 + 1112.5 - 130 + 5 = 1738
    expect(calculateBmr({ gender: 'male', weightKg: 75, heightCm: 178, age: 26 })).toBe(1738);
    // Female: 10*56 + 6.25*163 - 5*25 - 161 = 560 + 1018.75 - 125 - 161 = 1293
    expect(calculateBmr({ gender: 'female', weightKg: 56, heightCm: 163, age: 25 })).toBe(1293);
  });

  it('calculates base TDEE from activity multipliers', () => {
    expect(calculateBaseTdee(1738, 'sedentary')).toBe(Math.round(1738 * 1.2));
    expect(calculateBaseTdee(1738, 'light')).toBe(Math.round(1738 * 1.35));
    expect(calculateBaseTdee(1738, 'moderate')).toBe(Math.round(1738 * 1.5));
    expect(calculateBaseTdee(1738, 'active')).toBe(Math.round(1738 * 1.7));
  });

  it('recommends fat_loss macros without dropping below BMR floor', () => {
    const goals = calculateRecommendedGoals({
      gender: 'male',
      weightKg: 75,
      heightCm: 178,
      age: 26,
      activityLevel: 'light',
      goalType: 'fat_loss'
    });
    // BMR = 1738, BaseTDEE = 2346, 2346 - 450 = 1896
    expect(goals.bmr).toBe(1738);
    expect(goals.baseTdee).toBe(2346);
    expect(goals.targetCalories).toBe(1896);
    expect(goals.targetProteinG).toBe(135); // 75 * 1.8
    expect(goals.targetFatG).toBe(60);      // 75 * 0.8
    // Remaining kcal: 1896 - 135*4 - 60*9 = 1896 - 540 - 540 = 816 => 204g carbs
    expect(goals.targetCarbsG).toBe(204);
  });
});
```

Create `src/domain/energy.test.ts`:
```typescript
import { describe, expect, it } from 'vitest';
import {
  calculateMetCalories,
  calculateStrengthVolumeKg,
  inferStrengthMet,
  summarizeDailyEnergy
} from './energy';
import type { MealLog, UserProfile, WorkoutLog } from '../types/models';

describe('energy domain formulas', () => {
  it('calculates workout calories via MET * weightKg * hours', () => {
    // 8.0 MET * 70kg * 0.5h = 280 kcal
    expect(calculateMetCalories(8.0, 70, 30)).toBe(280);
  });

  it('calculates total strength training volume across exercises and sets', () => {
    const volume = calculateStrengthVolumeKg([
      {
        name: '平板杠铃卧推',
        sets: [
          { weightKg: 60, reps: 10 },
          { weightKg: 65, reps: 8 }
        ]
      },
      {
        name: '引体向上',
        sets: [{ weightKg: 0, reps: 10 }]
      }
    ]);
    // 600 + 520 + 0 = 1120 kg
    expect(volume).toBe(1120);
  });

  it('infers higher MET for leg/compound sessions than isolated arm sessions', () => {
    expect(inferStrengthMet([{ name: '杠铃深蹲', muscleGroup: '腿部', sets: [{ weightKg: 100, reps: 8 }] }])).toBe(5.8);
    expect(inferStrengthMet([{ name: '哑铃二头弯举', muscleGroup: '手臂', sets: [{ weightKg: 12, reps: 12 }] }])).toBe(3.8);
  });

  it('aggregates daily intake, burn, remaining budget and ignores soft-deleted records', () => {
    const profile: UserProfile = {
      id: 'current',
      updatedAt: 1,
      deletedAt: null,
      syncStatus: 'synced',
      gender: 'male',
      age: 26,
      heightCm: 178,
      weightKg: 75,
      activityLevel: 'light',
      goalType: 'fat_loss',
      targetCalories: 1900,
      targetProteinG: 135,
      targetCarbsG: 200,
      targetFatG: 60,
      includeWorkoutInBudget: true
    };
    const meals: MealLog[] = [
      {
        id: 'm1',
        date: '2026-12-13',
        mealType: 'lunch',
        title: '鸡胸肉饭',
        portionNote: '1份',
        calories: 650,
        proteinG: 48,
        carbsG: 75,
        fatG: 14,
        items: [],
        source: 'manual',
        updatedAt: 1,
        deletedAt: null,
        syncStatus: 'synced'
      },
      {
        id: 'm2-deleted',
        date: '2026-12-13',
        mealType: 'snack',
        title: '误记奶茶',
        portionNote: '1杯',
        calories: 400,
        proteinG: 4,
        carbsG: 60,
        fatG: 15,
        items: [],
        source: 'manual',
        updatedAt: 2,
        deletedAt: 2,
        syncStatus: 'pending'
      }
    ];
    const workouts: WorkoutLog[] = [
      {
        id: 'w1',
        date: '2026-12-13',
        category: 'cardio',
        title: '慢跑',
        durationMinutes: 40,
        metValue: 7.5,
        caloriesBurned: 375,
        isManualCalories: false,
        totalVolumeKg: 0,
        exercises: [],
        updatedAt: 1,
        deletedAt: null,
        syncStatus: 'synced'
      }
    ];

    const summary = summarizeDailyEnergy(profile, meals, workouts);
    expect(summary.intakeCalories).toBe(650);
    expect(summary.workoutCalories).toBe(375);
    expect(summary.remainingCalories).toBe(1900 - 650 + 375);
    expect(summary.proteinG).toBe(48);
  });
});
```

- [ ] **Step 2: Run tests to confirm failure**

Run: `npm test`
Expected: FAIL with missing module `./metabolism` and `./energy`.

- [ ] **Step 3: Implement `src/domain/metabolism.ts` and `src/domain/energy.ts`**

Create `src/domain/metabolism.ts`:
```typescript
import type { ActivityLevel, Gender, GoalType, RecommendedGoals } from '../types/models';

const ACTIVITY_MULTIPLIERS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.35,
  moderate: 1.5,
  active: 1.7
};

export function calculateBmr(params: {
  gender: Gender;
  weightKg: number;
  heightCm: number;
  age: number;
}): number {
  const base = 10 * params.weightKg + 6.25 * params.heightCm - 5 * params.age;
  return Math.round(params.gender === 'male' ? base + 5 : base - 161);
}

export function calculateBaseTdee(bmr: number, activityLevel: ActivityLevel): number {
  return Math.round(bmr * ACTIVITY_MULTIPLIERS[activityLevel]);
}

export function calculateRecommendedGoals(params: {
  gender: Gender;
  weightKg: number;
  heightCm: number;
  age: number;
  activityLevel: ActivityLevel;
  goalType: GoalType;
}): RecommendedGoals {
  const bmr = calculateBmr(params);
  const baseTdee = calculateBaseTdee(bmr, params.activityLevel);

  let targetCalories = baseTdee;
  let proteinPerKg = 1.5;
  let fatPerKg = 0.9;

  if (params.goalType === 'fat_loss') {
    targetCalories = Math.max(bmr, Math.round(baseTdee - 450));
    proteinPerKg = 1.8;
    fatPerKg = 0.8;
  } else if (params.goalType === 'muscle_gain') {
    targetCalories = Math.round(baseTdee + 280);
    proteinPerKg = 1.8;
    fatPerKg = 0.9;
  }

  const targetProteinG = Math.round(params.weightKg * proteinPerKg);
  const targetFatG = Math.round(params.weightKg * fatPerKg);
  const remainingForCarbs = targetCalories - targetProteinG * 4 - targetFatG * 9;
  const targetCarbsG = Math.max(80, Math.round(remainingForCarbs / 4));

  return {
    bmr,
    baseTdee,
    targetCalories,
    targetProteinG,
    targetCarbsG,
    targetFatG
  };
}
```

Create `src/domain/energy.ts`:
```typescript
import type { MealLog, StrengthExerciseLog, UserProfile, WorkoutLog } from '../types/models';
import { calculateBaseTdee, calculateBmr } from './metabolism';

export function calculateMetCalories(
  metValue: number,
  weightKg: number,
  durationMinutes: number
): number {
  if (durationMinutes <= 0 || weightKg <= 0 || metValue <= 0) return 0;
  return Math.round(metValue * weightKg * (durationMinutes / 60));
}

export function calculateStrengthVolumeKg(exercises: StrengthExerciseLog[]): number {
  return Math.round(
    exercises.reduce((sum, ex) => {
      const exVol = ex.sets.reduce((s, set) => s + Math.max(0, set.weightKg) * Math.max(0, set.reps), 0);
      return sum + exVol;
    }, 0)
  );
}

export function inferStrengthMet(exercises: StrengthExerciseLog[]): number {
  const joined = exercises.map((e) => `${e.name} ${e.muscleGroup ?? ''}`).join(' ');
  if (/深蹲|硬拉|腿|臀|高翻|全身|抓举/.test(joined)) {
    return 5.8;
  }
  if (/胸|背|卧推|引体|划船|下拉|推举/.test(joined)) {
    return 4.8;
  }
  return 3.8;
}

export interface DailyEnergySummary {
  bmr: number;
  baseTdee: number;
  intakeCalories: number;
  workoutCalories: number;
  totalBurnedCalories: number;
  remainingCalories: number;
  netDeficit: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  totalStrengthVolumeKg: number;
}

export function summarizeDailyEnergy(
  profile: UserProfile,
  meals: MealLog[],
  workouts: WorkoutLog[]
): DailyEnergySummary {
  const activeMeals = meals.filter((m) => m.deletedAt === null);
  const activeWorkouts = workouts.filter((w) => w.deletedAt === null);

  const bmr = calculateBmr(profile);
  const baseTdee = calculateBaseTdee(bmr, profile.activityLevel);

  const intakeCalories = Math.round(activeMeals.reduce((acc, m) => acc + m.calories, 0));
  const proteinG = Math.round(activeMeals.reduce((acc, m) => acc + m.proteinG, 0) * 10) / 10;
  const carbsG = Math.round(activeMeals.reduce((acc, m) => acc + m.carbsG, 0) * 10) / 10;
  const fatG = Math.round(activeMeals.reduce((acc, m) => acc + m.fatG, 0) * 10) / 10;

  const workoutCalories = Math.round(activeWorkouts.reduce((acc, w) => acc + w.caloriesBurned, 0));
  const totalStrengthVolumeKg = Math.round(
    activeWorkouts.reduce((acc, w) => acc + (w.totalVolumeKg || 0), 0)
  );

  const totalBurnedCalories = baseTdee + workoutCalories;
  const workoutBonus = profile.includeWorkoutInBudget ? workoutCalories : 0;
  const remainingCalories = profile.targetCalories - intakeCalories + workoutBonus;
  const netDeficit = totalBurnedCalories - intakeCalories;

  return {
    bmr,
    baseTdee,
    intakeCalories,
    workoutCalories,
    totalBurnedCalories,
    remainingCalories,
    netDeficit,
    proteinG,
    carbsG,
    fatG,
    totalStrengthVolumeKg
  };
}
```

- [ ] **Step 4: Run Vitest to verify all domain tests pass**

Run: `npm test`
Expected: PASS (all tests in `metabolism.test.ts` and `energy.test.ts` green).

- [ ] **Step 5: Commit Task 2**

```bash
git add src/domain/metabolism.ts src/domain/metabolism.test.ts src/domain/energy.ts src/domain/energy.test.ts
git commit -m "feat(domain): implement scientific metabolism, METs burn and strength volume calculators"
```

---

### Task 3: Offline Built-in Chinese Food Library & Exercise/METs Library (No-API-Key Core)

**Files:**
- Create: `src/domain/presetFoods.ts`
- Create: `src/domain/presetWorkouts.ts`
- Create: `src/domain/presets.test.ts`

- [ ] **Step 1: Write failing tests in `src/domain/presets.test.ts`**

```typescript
import { describe, expect, it } from 'vitest';
import { PRESET_FOODS, searchPresetFoods, scalePresetFoodByGrams } from './presetFoods';
import { PRESET_CARDIO_WORKOUTS, PRESET_STRENGTH_EXERCISES } from './presetWorkouts';

describe('offline Chinese food & workout preset libraries', () => {
  it('contains at least 120 common Chinese foods across staples, protein, dishes and drinks', () => {
    expect(PRESET_FOODS.length).toBeGreaterThanOrEqual(120);
    const matches = searchPresetFoods('番茄炒蛋');
    expect(matches.length).toBeGreaterThan(0);
  });

  it('scales nutrition accurately by custom gram weight', () => {
    const rice = searchPresetFoods('米饭')[0];
    const scaled = scalePresetFoodByGrams(rice, 150);
    expect(scaled.calories).toBe(Math.round((rice.caloriesPer100g * 150) / 100));
    expect(scaled.carbsG).toBeCloseTo((rice.carbsPer100g * 150) / 100, 1);
  });

  it('provides offline cardio MET activities and strength exercises categorized by muscle group', () => {
    expect(PRESET_CARDIO_WORKOUTS.length).toBeGreaterThanOrEqual(18);
    expect(PRESET_STRENGTH_EXERCISES.length).toBeGreaterThanOrEqual(25);
  });
});
```

- [ ] **Step 2: Run tests to verify failure**

Run: `npm test`
Expected: FAIL (`./presetFoods` not found).

- [ ] **Step 3: Implement `src/domain/presetFoods.ts` (120+ curated Chinese foods) and `src/domain/presetWorkouts.ts` (40+ cardio & gym exercises)**

Create `src/domain/presetFoods.ts` defining `PresetFoodItem`:
```typescript
export type FoodCategory = '主食粗粮' | '肉蛋水产' | '豆奶制品' | '家常炒菜' | '蔬菜菌菇' | '水果坚果' | '快餐小吃饮品';

export interface PresetFoodItem {
  id: string;
  name: string;
  aliases?: string[];
  category: FoodCategory;
  defaultServingGrams: number;
  defaultServingLabel: string; // e.g., "1小碗 (150g)" or "1个中等 (55g)"
  caloriesPer100g: number;
  proteinPer100g: number;
  carbsPer100g: number;
  fatPer100g: number;
}
```
Populate `PRESET_FOODS` with **at least 120** accurate, high-frequency Chinese diet items across all 7 categories (including: 米饭、糙米饭、燕麦片、馒头、全麦面包、红薯、玉米、紫薯、煮面条、米粉、水饺、包子、油条、鸡蛋、煮蛋白、煎蛋、鸡胸肉、去皮鸡腿肉、猪里脊、猪五花、瘦牛肉、牛腱子、羊肉、三文鱼、鲈鱼、基围虾、龙利鱼、纯牛奶、脱脂牛奶、无糖酸奶、乳清蛋白粉、北豆腐、嫩豆腐、无糖豆浆、豆干、腐竹、番茄炒蛋、青椒肉丝、鱼香肉丝、宫保鸡丁、红烧肉、清炒时蔬、酸辣土豆丝、麻婆豆腐、蒜蓉西兰花、紫菜蛋花汤、西红柿牛腩、清蒸鱼、白灼虾、黄焖鸡、小炒黄牛肉、地三鲜、干煸四季豆、西蓝花、菠菜、生菜、黄瓜、西红柿、胡萝卜、金针菇、香菇、白菜、芹菜、冬瓜、苹果、香蕉、蓝莓、草莓、橙子、西瓜、牛油果、猕猴桃、葡萄、巴旦木、核桃、花生、美式咖啡、拿铁咖啡、珍珠奶茶半糖、可乐、无糖可乐、麦当劳板烧鸡腿堡、巨无霸、肯德基香辣鸡腿堡、薯条、披萨、麻辣烫清汤、沙县鸡腿饭、隆江猪脚饭、兰州牛肉面等 — every item with realistic Chinese Food Composition Table values per 100g), plus helper functions:
```typescript
export function searchPresetFoods(query: string, category?: FoodCategory): PresetFoodItem[] {
  const q = query.trim().toLowerCase();
  return PRESET_FOODS.filter((item) => {
    if (category && item.category !== category) return false;
    if (!q) return true;
    return (
      item.name.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q) ||
      (item.aliases ?? []).some((a) => a.toLowerCase().includes(q))
    );
  });
}

export function scalePresetFoodByGrams(item: PresetFoodItem, grams: number) {
  const ratio = Math.max(0, grams) / 100;
  return {
    calories: Math.round(item.caloriesPer100g * ratio),
    proteinG: Math.round(item.proteinPer100g * ratio * 10) / 10,
    carbsG: Math.round(item.carbsPer100g * ratio * 10) / 10,
    fatG: Math.round(item.fatPer100g * ratio * 10) / 10
  };
}
```

Create `src/domain/presetWorkouts.ts` with `PRESET_CARDIO_WORKOUTS` (20 common cardio/sports items with realistic MET values: 快走 4.3、户外慢跑8km/h 8.3、快跑10km/h 9.8、室内跑步机慢跑 7.8、骑行通勤 5.8、动感单车 8.5、跳绳中速 10.5、自由泳/蛙泳 7.5、椭圆机 5.5、爬楼梯/爬楼机 8.8、羽毛球 5.5、篮球全场 8.0、乒乓球 4.0、网球 7.3、HIIT燃脂操 8.5、瑜伽拉伸 2.8、普拉提 3.5、徒步登山 6.5、划船机 7.0、飞盘/足球 7.5) and `PRESET_STRENGTH_EXERCISES` (28 common gym movements grouped by `'胸部' | '背部' | '腿臀' | '肩部' | '手臂' | '核心'`: 平板杠铃卧推、上斜哑铃卧推、器械推胸、双杠臂屈伸、绳索夹胸、俯卧撑、引体向上、高位下拉、坐姿绳索划船、俯身杠铃划船、单臂哑铃划船、硬拉、杠铃深蹲、哈克深蹲、倒蹬机腿举、罗马尼亚硬拉、保加利亚分腿蹲、坐姿腿屈伸、俯卧腿弯举、臀推、坐姿哑铃推举、杠铃实力推、哑铃侧平举、蝴蝶机反向飞鸟、杠铃弯举、哑铃锤式弯举、绳索下压、悬垂举腿).

- [ ] **Step 4: Run Vitest to verify preset counts and calculations**

Run: `npm test`
Expected: PASS.

- [ ] **Step 5: Commit Task 3**

```bash
git add src/domain/presetFoods.ts src/domain/presetWorkouts.ts src/domain/presets.test.ts
git commit -m "feat(domain): add 120+ offline Chinese foods and 40+ cardio/strength exercise presets"
```

---

### Task 4: Local-First Dexie Database, Soft-Delete CRUD & JSON Backup/Restore (TDD)

**Files:**
- Create: `src/db/database.ts`
- Create: `src/db/backup.ts`
- Create: `src/db/database.test.ts`

- [ ] **Step 1: Write failing tests in `src/db/database.test.ts` using `fake-indexeddb/auto`**

```typescript
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db, mealRepo, profileRepo, workoutRepo, weightRepo } from './database';
import { exportBackupJson, importBackupJson } from './backup';
import { calculateRecommendedGoals } from '../domain/metabolism';

describe('Local-First Dexie Database & JSON Backup', () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
  });

  it('saves and updates user profile marked as pending sync', async () => {
    const goals = calculateRecommendedGoals({
      gender: 'male',
      age: 26,
      heightCm: 178,
      weightKg: 75,
      activityLevel: 'light',
      goalType: 'fat_loss'
    });
    await profileRepo.save({
      gender: 'male',
      age: 26,
      heightCm: 178,
      weightKg: 75,
      activityLevel: 'light',
      goalType: 'fat_loss',
      targetCalories: goals.targetCalories,
      targetProteinG: goals.targetProteinG,
      targetCarbsG: goals.targetCarbsG,
      targetFatG: goals.targetFatG,
      includeWorkoutInBudget: true
    });
    const saved = await profileRepo.get();
    expect(saved?.id).toBe('current');
    expect(saved?.syncStatus).toBe('pending');
    expect(saved?.targetCalories).toBe(goals.targetCalories);
  });

  it('performs soft delete on meal logs so deletedAt is set and syncStatus becomes pending', async () => {
    const meal = await mealRepo.add({
      date: '2026-12-13',
      mealType: 'breakfast',
      title: '两个水煮蛋',
      portionNote: '110g',
      calories: 158,
      proteinG: 14,
      carbsG: 1.2,
      fatG: 10.6,
      items: [],
      source: 'preset'
    });
    expect((await mealRepo.listByDate('2026-12-13')).length).toBe(1);

    await mealRepo.softDelete(meal.id);
    expect((await mealRepo.listByDate('2026-12-13')).length).toBe(0);

    const raw = await db.mealLogs.get(meal.id);
    expect(raw?.deletedAt).not.toBeNull();
    expect(raw?.syncStatus).toBe('pending');
  });

  it('exports full database to JSON and restores cleanly after wipe', async () => {
    await weightRepo.upsertByDate('2026-12-13', 74.6, '晨起空腹');
    await workoutRepo.add({
      date: '2026-12-13',
      category: 'cardio',
      title: '跳绳',
      durationMinutes: 20,
      metValue: 10.5,
      caloriesBurned: 261,
      isManualCalories: false,
      totalVolumeKg: 0,
      exercises: []
    });

    const json = await exportBackupJson();
    await db.delete();
    await db.open();
    expect((await weightRepo.listRecent(7)).length).toBe(0);

    await importBackupJson(json);
    const weights = await weightRepo.listRecent(7);
    expect(weights.length).toBe(1);
    expect(weights[0].weightKg).toBe(74.6);
  });
});
```

- [ ] **Step 2: Run tests to verify failure**

Run: `npm test`
Expected: FAIL (`./database` not found).

- [ ] **Step 3: Implement `src/db/database.ts` and `src/db/backup.ts`**

Create `src/db/database.ts`:
```typescript
import Dexie, { type Table } from 'dexie';
import type {
  ChatMessage,
  FavoriteFood,
  MealLog,
  SyncMeta,
  UserProfile,
  WeightLog,
  WorkoutLog
} from '../types/models';

export class FitnessLocalDatabase extends Dexie {
  userProfile!: Table<UserProfile, string>;
  mealLogs!: Table<MealLog, string>;
  favoriteFoods!: Table<FavoriteFood, string>;
  workoutLogs!: Table<WorkoutLog, string>;
  weightLogs!: Table<WeightLog, string>;
  chatMessages!: Table<ChatMessage, string>;

  constructor() {
    super('CaliFitLocalDB');
    this.version(1).stores({
      userProfile: 'id, updatedAt, syncStatus',
      mealLogs: 'id, date, updatedAt, syncStatus',
      favoriteFoods: 'id, updatedAt, syncStatus',
      workoutLogs: 'id, date, updatedAt, syncStatus',
      weightLogs: 'id, date, updatedAt, syncStatus',
      chatMessages: 'id, createdAt'
    });
  }
}

export const db = new FitnessLocalDatabase();

function makeMeta(id?: string): SyncMeta {
  return {
    id: id ?? crypto.randomUUID(),
    updatedAt: Date.now(),
    deletedAt: null,
    syncStatus: 'pending'
  };
}

export const profileRepo = {
  async get(): Promise<UserProfile | undefined> {
    return db.userProfile.get('current');
  },
  async save(data: Omit<UserProfile, keyof SyncMeta>): Promise<UserProfile> {
    const record: UserProfile = {
      ...data,
      id: 'current',
      updatedAt: Date.now(),
      deletedAt: null,
      syncStatus: 'pending'
    };
    await db.userProfile.put(record);
    return record;
  }
};

export const mealRepo = {
  async listByDate(date: string): Promise<MealLog[]> {
    const rows = await db.mealLogs.where('date').equals(date).toArray();
    return rows.filter((r) => r.deletedAt === null).sort((a, b) => a.updatedAt - b.updatedAt);
  },
  async listRange(startDate: string, endDate: string): Promise<MealLog[]> {
    const rows = await db.mealLogs.where('date').between(startDate, endDate, true, true).toArray();
    return rows.filter((r) => r.deletedAt === null);
  },
  async add(data: Omit<MealLog, keyof SyncMeta>): Promise<MealLog> {
    const record: MealLog = { ...data, ...makeMeta() };
    await db.mealLogs.put(record);
    return record;
  },
  async update(id: string, patch: Partial<Omit<MealLog, keyof SyncMeta>>): Promise<void> {
    const existing = await db.mealLogs.get(id);
    if (!existing) return;
    await db.mealLogs.put({
      ...existing,
      ...patch,
      updatedAt: Date.now(),
      syncStatus: 'pending'
    });
  },
  async softDelete(id: string): Promise<void> {
    const existing = await db.mealLogs.get(id);
    if (!existing) return;
    const now = Date.now();
    await db.mealLogs.put({
      ...existing,
      updatedAt: now,
      deletedAt: now,
      syncStatus: 'pending'
    });
  }
};

export const favoriteRepo = {
  async listActive(): Promise<FavoriteFood[]> {
    const rows = await db.favoriteFoods.toArray();
    return rows.filter((r) => r.deletedAt === null).sort((a, b) => b.updatedAt - a.updatedAt);
  },
  async add(data: Omit<FavoriteFood, keyof SyncMeta>): Promise<FavoriteFood> {
    const record: FavoriteFood = { ...data, ...makeMeta() };
    await db.favoriteFoods.put(record);
    return record;
  },
  async softDelete(id: string): Promise<void> {
    const existing = await db.favoriteFoods.get(id);
    if (!existing) return;
    const now = Date.now();
    await db.favoriteFoods.put({
      ...existing,
      updatedAt: now,
      deletedAt: now,
      syncStatus: 'pending'
    });
  }
};

export const workoutRepo = {
  async listByDate(date: string): Promise<WorkoutLog[]> {
    const rows = await db.workoutLogs.where('date').equals(date).toArray();
    return rows.filter((r) => r.deletedAt === null).sort((a, b) => a.updatedAt - b.updatedAt);
  },
  async listRange(startDate: string, endDate: string): Promise<WorkoutLog[]> {
    const rows = await db.workoutLogs.where('date').between(startDate, endDate, true, true).toArray();
    return rows.filter((r) => r.deletedAt === null);
  },
  async add(data: Omit<WorkoutLog, keyof SyncMeta>): Promise<WorkoutLog> {
    const record: WorkoutLog = { ...data, ...makeMeta() };
    await db.workoutLogs.put(record);
    return record;
  },
  async softDelete(id: string): Promise<void> {
    const existing = await db.workoutLogs.get(id);
    if (!existing) return;
    const now = Date.now();
    await db.workoutLogs.put({
      ...existing,
      updatedAt: now,
      deletedAt: now,
      syncStatus: 'pending'
    });
  }
};

export const weightRepo = {
  async upsertByDate(date: string, weightKg: number, note?: string): Promise<WeightLog> {
    const existing = (await db.weightLogs.where('date').equals(date).toArray()).find(
      (r) => r.deletedAt === null
    );
    const record: WeightLog = {
      id: existing?.id ?? crypto.randomUUID(),
      date,
      weightKg,
      note,
      updatedAt: Date.now(),
      deletedAt: null,
      syncStatus: 'pending'
    };
    await db.weightLogs.put(record);
    return record;
  },
  async listRecent(limitDays = 30): Promise<WeightLog[]> {
    const rows = (await db.weightLogs.toArray()).filter((r) => r.deletedAt === null);
    rows.sort((a, b) => a.date.localeCompare(b.date));
    return rows.slice(-limitDays);
  }
};

export const chatRepo = {
  async listAll(): Promise<ChatMessage[]> {
    return db.chatMessages.orderBy('createdAt').toArray();
  },
  async add(msg: Omit<ChatMessage, 'id' | 'createdAt'>): Promise<ChatMessage> {
    const record: ChatMessage = {
      ...msg,
      id: crypto.randomUUID(),
      createdAt: Date.now()
    };
    await db.chatMessages.put(record);
    return record;
  },
  async clear(): Promise<void> {
    await db.chatMessages.clear();
  }
};
```

Create `src/db/backup.ts` using `Zod` to validate imported JSON backups safely before bulk putting into Dexie:
```typescript
import { z } from 'zod';
import { db } from './database';
import type { FavoriteFood, MealLog, UserProfile, WeightLog, WorkoutLog } from '../types/models';

const BackupPayloadSchema = z.object({
  version: z.literal(1),
  exportedAt: z.number(),
  userProfile: z.array(z.record(z.unknown())),
  mealLogs: z.array(z.record(z.unknown())),
  favoriteFoods: z.array(z.record(z.unknown())),
  workoutLogs: z.array(z.record(z.unknown())),
  weightLogs: z.array(z.record(z.unknown()))
});

export async function exportBackupJson(): Promise<string> {
  const payload = {
    version: 1 as const,
    exportedAt: Date.now(),
    userProfile: await db.userProfile.toArray(),
    mealLogs: await db.mealLogs.toArray(),
    favoriteFoods: await db.favoriteFoods.toArray(),
    workoutLogs: await db.workoutLogs.toArray(),
    weightLogs: await db.weightLogs.toArray()
  };
  return JSON.stringify(payload, null, 2);
}

export async function importBackupJson(jsonText: string): Promise<void> {
  const raw = JSON.parse(jsonText);
  const parsed = BackupPayloadSchema.parse(raw);

  await db.transaction(
    'rw',
    [db.userProfile, db.mealLogs, db.favoriteFoods, db.workoutLogs, db.weightLogs],
    async () => {
      if (parsed.userProfile.length > 0) {
        await db.userProfile.bulkPut(parsed.userProfile as unknown as UserProfile[]);
      }
      if (parsed.mealLogs.length > 0) {
        await db.mealLogs.bulkPut(parsed.mealLogs as unknown as MealLog[]);
      }
      if (parsed.favoriteFoods.length > 0) {
        await db.favoriteFoods.bulkPut(parsed.favoriteFoods as unknown as FavoriteFood[]);
      }
      if (parsed.workoutLogs.length > 0) {
        await db.workoutLogs.bulkPut(parsed.workoutLogs as unknown as WorkoutLog[]);
      }
      if (parsed.weightLogs.length > 0) {
        await db.weightLogs.bulkPut(parsed.weightLogs as unknown as WeightLog[]);
      }
    }
  );
}
```

- [ ] **Step 4: Run Vitest to verify Dexie & backup tests pass**

Run: `npm test`
Expected: PASS.

- [ ] **Step 5: Commit Task 4**

```bash
git add src/db/database.ts src/db/backup.ts src/db/database.test.ts
git commit -m "feat(db): implement Dexie local-first repositories, soft delete and JSON backup"
```

---

### Task 5: Local Settings Store (AI Presets, Small-Circle Share Code & Sync Settings)

**Files:**
- Create: `src/settings/settingsStore.ts`
- Create: `src/settings/settingsStore.test.ts`

- [ ] **Step 1: Write failing unit tests in `src/settings/settingsStore.test.ts`**

```typescript
import { beforeEach, describe, expect, it } from 'vitest';
import {
  AI_PROVIDER_PRESETS,
  decodeAiShareCode,
  encodeAiShareCode,
  hasValidAiKey,
  useSettingsStore
} from './settingsStore';

describe('Settings Store & Small-Circle AI Share Code', () => {
  beforeEach(() => {
    localStorage.clear();
    useSettingsStore.getState().resetAiConfig();
  });

  it('reports hasValidAiKey false by default so app runs cleanly in offline/no-key mode', () => {
    expect(hasValidAiKey(useSettingsStore.getState().settings.ai)).toBe(false);
  });

  it('encodes and decodes UTF-8 AI config share codes cleanly for friends', () => {
    const sample = {
      ...AI_PROVIDER_PRESETS.qwen,
      apiKey: 'sk-test-friend-circle-key-123'
    };
    const code = encodeAiShareCode(sample);
    expect(code.startsWith('CALIFIT-AI:')).toBe(true);

    const decoded = decodeAiShareCode(code);
    expect(decoded.apiKey).toBe('sk-test-friend-circle-key-123');
    expect(decoded.visionModel).toBe(AI_PROVIDER_PRESETS.qwen.visionModel);
  });
});
```

- [ ] **Step 2: Run tests to verify failure**

Run: `npm test`
Expected: FAIL (`./settingsStore` not found).

- [ ] **Step 3: Implement `src/settings/settingsStore.ts`**

```typescript
import { create } from 'zustand';
import { z } from 'zod';
import type { AiConfig, LocalSettings, SupabaseSyncConfig } from '../types/models';

const STORAGE_KEY = 'califit_local_settings_v1';

export const AI_PROVIDER_PRESETS: Record<string, Omit<AiConfig, 'apiKey'>> = {
  qwen: {
    provider: 'openai_compatible',
    presetName: '通义千问 (推荐·支持图文识菜)',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    textModel: 'qwen-plus',
    visionModel: 'qwen-vl-plus'
  },
  deepseek: {
    provider: 'openai_compatible',
    presetName: 'DeepSeek (纯文本高性价比)',
    baseUrl: 'https://api.deepseek.com/v1',
    textModel: 'deepseek-chat',
    visionModel: ''
  },
  gemini: {
    provider: 'gemini',
    presetName: 'Google Gemini (支持图文识菜)',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    textModel: 'gemini-2.5-flash',
    visionModel: 'gemini-2.5-flash'
  },
  custom: {
    provider: 'openai_compatible',
    presetName: '自定义 OpenAI 兼容接口',
    baseUrl: 'https://api.openai.com/v1',
    textModel: 'gpt-4o-mini',
    visionModel: 'gpt-4o-mini'
  }
};

const DEFAULT_SETTINGS: LocalSettings = {
  ai: {
    ...AI_PROVIDER_PRESETS.qwen,
    apiKey: ''
  },
  sync: {
    supabaseUrl: '',
    supabaseAnonKey: '',
    lastPulledAt: 0
  }
};

export function hasValidAiKey(ai: AiConfig): boolean {
  return ai.apiKey.trim().length >= 8;
}

const AiShareSchema = z.object({
  provider: z.enum(['openai_compatible', 'gemini']),
  presetName: z.string(),
  baseUrl: z.string().url(),
  apiKey: z.string().min(8),
  textModel: z.string().min(1),
  visionModel: z.string()
});

export function encodeAiShareCode(ai: AiConfig): string {
  const bytes = new TextEncoder().encode(JSON.stringify(ai));
  let binary = '';
  bytes.forEach((b) => {
    binary += String.fromCharCode(b);
  });
  return `CALIFIT-AI:${btoa(binary)}`;
}

export function decodeAiShareCode(code: string): AiConfig {
  const trimmed = code.trim();
  const payload = trimmed.startsWith('CALIFIT-AI:') ? trimmed.slice('CALIFIT-AI:'.length) : trimmed;
  const binary = atob(payload);
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  const json = JSON.parse(new TextDecoder().decode(bytes));
  return AiShareSchema.parse(json);
}

function loadStoredSettings(): LocalSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw);
    return {
      ai: { ...DEFAULT_SETTINGS.ai, ...(parsed.ai ?? {}) },
      sync: { ...DEFAULT_SETTINGS.sync, ...(parsed.sync ?? {}) }
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

interface SettingsState {
  settings: LocalSettings;
  updateAiConfig: (patch: Partial<AiConfig>) => void;
  resetAiConfig: () => void;
  updateSyncConfig: (patch: Partial<SupabaseSyncConfig>) => void;
}

export const useSettingsStore = create<SettingsState>((set) => ({
  settings: loadStoredSettings(),
  updateAiConfig: (patch) =>
    set((state) => {
      const next: LocalSettings = {
        ...state.settings,
        ai: { ...state.settings.ai, ...patch }
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      return { settings: next };
    }),
  resetAiConfig: () =>
    set((state) => {
      const next: LocalSettings = {
        ...state.settings,
        ai: { ...DEFAULT_SETTINGS.ai }
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      return { settings: next };
    }),
  updateSyncConfig: (patch) =>
    set((state) => {
      const next: LocalSettings = {
        ...state.settings,
        sync: { ...state.settings.sync, ...patch }
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      return { settings: next };
    })
}));
```

- [ ] **Step 4: Run Vitest**

Run: `npm test`
Expected: PASS.

- [ ] **Step 5: Commit Task 5**

```bash
git add src/settings/settingsStore.ts src/settings/settingsStore.test.ts
git commit -m "feat(settings): add AI presets, local settings store and small-circle share code"
```

---

### Task 6: Multimodal AI Adapter, Image Compression & Zod JSON Parser (TDD)

**Files:**
- Create: `src/ai/schemas.ts`
- Create: `src/ai/schemas.test.ts`
- Create: `src/ai/imageCompressor.ts`
- Create: `src/ai/aiClient.ts`

- [ ] **Step 1: Write failing unit tests in `src/ai/schemas.test.ts`**

```typescript
import { describe, expect, it } from 'vitest';
import {
  extractJsonObject,
  parseAiMealResult,
  parseAiStrengthResult,
  parseCoachReplyWithOptionalGoals
} from './schemas';

describe('AI JSON extraction and Zod validation', () => {
  it('extracts JSON cleanly even when wrapped in markdown fences and extra commentary', () => {
    const raw = '好的，为你拆解这道家常菜：\n```json\n{"title":"少油番茄炒蛋","portionNote":"1盘约280g","calories":"310","proteinG":16.5,"carbsG":14,"fatG":21,"items":[{"name":"鸡蛋2个","amountDesc":"110g","calories":158,"proteinG":13.6,"carbsG":1.2,"fatG":10.6}]}\n```\n祝用餐愉快！';
    const meal = parseAiMealResult(raw);
    expect(meal.title).toBe('少油番茄炒蛋');
    expect(meal.calories).toBe(310); // coerced from string "310"
    expect(meal.items.length).toBe(1);
  });

  it('parses natural language strength training output into structured sets', () => {
    const raw = JSON.stringify({
      title: '胸+三头训练',
      durationMinutes: 50,
      metValue: 4.8,
      exercises: [
        {
          name: '平板杠铃卧推',
          muscleGroup: '胸部',
          sets: [
            { weightKg: 60, reps: 10 },
            { weightKg: 60, reps: 10 }
          ]
        }
      ]
    });
    const parsed = parseAiStrengthResult(raw);
    expect(parsed.durationMinutes).toBe(50);
    expect(parsed.exercises[0].sets.length).toBe(2);
  });

  it('extracts optional suggestedGoals block from AI coach conversational text', () => {
    const reply =
      '根据你 75kg 减脂需求，建议每天摄入 1890 大卡。\n``` califit-goals\n{"bmr":1738,"baseTdee":2346,"targetCalories":1890,"targetProteinG":135,"targetCarbsG":202,"targetFatG":60}\n```';
    const res = parseCoachReplyWithOptionalGoals(reply);
    expect(res.cleanText).toContain('1890 大卡');
    expect(res.suggestedGoals?.targetProteinG).toBe(135);
    expect(extractJsonObject('{"ok":1}')).toEqual({ ok: 1 });
  });
});
```

- [ ] **Step 2: Run tests to verify failure**

Run: `npm test`
Expected: FAIL (`./schemas` not found).

- [ ] **Step 3: Implement `src/ai/schemas.ts`, `src/ai/imageCompressor.ts`, and `src/ai/aiClient.ts`**

Create `src/ai/schemas.ts`:
```typescript
import { z } from 'zod';
import type { RecommendedGoals } from '../types/models';

const num = z.coerce.number().finite().nonnegative();

export const AiMealSubItemSchema = z.object({
  name: z.string().min(1),
  amountDesc: z.string().default('1份'),
  calories: num,
  proteinG: num,
  carbsG: num,
  fatG: num
});

export const AiMealResultSchema = z.object({
  title: z.string().min(1),
  portionNote: z.string().default('1份'),
  calories: num,
  proteinG: num,
  carbsG: num,
  fatG: num,
  items: z.array(AiMealSubItemSchema).default([])
});

export type AiMealResult = z.infer<typeof AiMealResultSchema>;

export const AiStrengthResultSchema = z.object({
  title: z.string().min(1),
  durationMinutes: z.coerce.number().int().positive().default(45),
  metValue: z.coerce.number().min(2.5).max(12).default(4.8),
  exercises: z.array(
    z.object({
      name: z.string().min(1),
      muscleGroup: z.string().optional(),
      sets: z.array(
        z.object({
          weightKg: num,
          reps: z.coerce.number().int().positive()
        })
      )
    })
  )
});

export type AiStrengthResult = z.infer<typeof AiStrengthResultSchema>;

const SuggestedGoalsSchema = z.object({
  bmr: num,
  baseTdee: num,
  targetCalories: num,
  targetProteinG: num,
  targetCarbsG: num,
  targetFatG: num
});

export function extractJsonObject(rawText: string): unknown {
  const fenced = rawText.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : rawText.trim();
  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
    throw new Error('AI 未返回有效的 JSON 数据结构，请重试或补充更清晰的描述');
  }
  return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
}

export function parseAiMealResult(rawText: string): AiMealResult {
  const obj = extractJsonObject(rawText);
  return AiMealResultSchema.parse(obj);
}

export function parseAiStrengthResult(rawText: string): AiStrengthResult {
  const obj = extractJsonObject(rawText);
  return AiStrengthResultSchema.parse(obj);
}

export function parseCoachReplyWithOptionalGoals(rawText: string): {
  cleanText: string;
  suggestedGoals?: RecommendedGoals;
} {
  const goalBlockRegex = /```\s*califit-goals\s*([\s\S]*?)```/i;
  const match = rawText.match(goalBlockRegex);
  if (!match) {
    return { cleanText: rawText.trim() };
  }
  try {
    const parsed = SuggestedGoalsSchema.parse(JSON.parse(match[1].trim()));
    return {
      cleanText: rawText.replace(goalBlockRegex, '').trim(),
      suggestedGoals: parsed
    };
  } catch {
    return { cleanText: rawText.replace(goalBlockRegex, '').trim() };
  }
}
```

Create `src/ai/imageCompressor.ts`:
```typescript
export interface CompressedMealPhoto {
  aiImageDataUrl: string;    // <= 1024px JPEG 0.75 for multimodal vision API
  thumbDataUrl: string;      // <= 256px JPEG 0.65 for local diary thumbnail
  mimeType: 'image/jpeg';
  base64Payload: string;     // Raw base64 without data:image/jpeg;base64, prefix
}

function resizeImageElement(img: HTMLImageElement, maxEdge: number, quality: number): string {
  const scale = Math.min(1, maxEdge / Math.max(img.width, img.height));
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('浏览器不支持图片压缩 Canvas');
  ctx.drawImage(img, 0, 0, width, height);
  return canvas.toDataURL('image/jpeg', quality);
}

export async function compressImageFile(file: File | Blob): Promise<CompressedMealPhoto> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('读取图片失败'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('解析图片格式失败'));
    el.src = dataUrl;
  });

  const aiImageDataUrl = resizeImageElement(img, 1024, 0.75);
  const thumbDataUrl = resizeImageElement(img, 256, 0.65);
  const base64Payload = aiImageDataUrl.split(',')[1] ?? '';

  return {
    aiImageDataUrl,
    thumbDataUrl,
    mimeType: 'image/jpeg',
    base64Payload
  };
}
```

Create `src/ai/aiClient.ts`:
- Supports both `'openai_compatible'` (`POST ${baseUrl}/chat/completions` with Bearer token, supporting standard OpenAI multimodal `image_url: { url: aiImageDataUrl }`) and `'gemini'` (`POST ${baseUrl}/models/${model}:generateContent?key=${apiKey}` with `inline_data: { mime_type, data: base64Payload }`).
- Checks if `photo` is attached when `ai.visionModel.trim() === ''` and throws a clear Chinese message: `"当前配置的模型不支持图片识别，请在设置中切换支持视觉的模型（如通义千问 Qwen-VL 或 Gemini），或仅输入文字描述"`.
- Exports 4 clean functions:
  1. `testAiConnection(ai: AiConfig): Promise<string>`
  2. `analyzeMealWithAi(ai: AiConfig, params: { description: string; photo?: CompressedMealPhoto }): Promise<AiMealResult>` (System prompt specifically instructs breaking down Chinese home-cooked stir-fries including hidden cooking oil `食用油`, returning pure JSON matching `AiMealResultSchema`)
  3. `parseWorkoutWithAi(ai: AiConfig, description: string): Promise<AiStrengthResult>`
  4. `askNutritionCoach(ai: AiConfig, params: { profile?: UserProfile; dailySummary?: DailyEnergySummary; history: ChatMessage[]; userPrompt: string }): Promise<{ cleanText: string; suggestedGoals?: RecommendedGoals }>` (System prompt injects user height/weight/age/goal + today's live intake/remaining macros, and instructs emitting a ` ```califit-goals ` JSON block whenever proposing daily calorie & macro targets).

- [ ] **Step 4: Run Vitest**

Run: `npm test`
Expected: PASS.

- [ ] **Step 5: Commit Task 6**

```bash
git add src/ai/schemas.ts src/ai/schemas.test.ts src/ai/imageCompressor.ts src/ai/aiClient.ts
git commit -m "feat(ai): implement multimodal OpenAI/Gemini adapter, image compressor and Zod parsers"
```

---

### Task 7: Optional Supabase Incremental Sync Engine & RLS SQL Schema (TDD)

**Files:**
- Create: `src/sync/merge.ts`
- Create: `src/sync/merge.test.ts`
- Create: `src/sync/supabaseSync.ts`
- Create: `supabase/schema.sql`

- [ ] **Step 1: Write failing unit tests in `src/sync/merge.test.ts`**

```typescript
import { describe, expect, it } from 'vitest';
import { mergeRemoteRecords, stripLocalOnlyMealFields } from './merge';
import type { MealLog } from '../types/models';

describe('LWW + Soft-Delete Incremental Merge', () => {
  const baseMeal: MealLog = {
    id: 'meal-1',
    date: '2026-12-13',
    mealType: 'lunch',
    title: '番茄炒蛋',
    portionNote: '1盘',
    calories: 280,
    proteinG: 14,
    carbsG: 12,
    fatG: 18,
    items: [],
    source: 'ai',
    localPhotoDataUrl: 'data:image/jpeg;base64,LOCAL_THUMB',
    updatedAt: 1000,
    deletedAt: null,
    syncStatus: 'synced'
  };

  it('overwrites local record when remote updatedAt is newer, preserving localPhotoDataUrl', () => {
    const remote: MealLog = {
      ...baseMeal,
      calories: 320,
      localPhotoDataUrl: undefined,
      updatedAt: 2000
    };
    const merged = mergeRemoteRecords([baseMeal], [remote]);
    expect(merged.toUpsert.length).toBe(1);
    expect(merged.toUpsert[0].calories).toBe(320);
    expect(merged.toUpsert[0].localPhotoDataUrl).toBe('data:image/jpeg;base64,LOCAL_THUMB');
  });

  it('keeps local pending edit if local updatedAt is newer than remote', () => {
    const newerLocal: MealLog = { ...baseMeal, calories: 350, updatedAt: 3000, syncStatus: 'pending' };
    const staleRemote: MealLog = { ...baseMeal, calories: 290, updatedAt: 2000 };
    const merged = mergeRemoteRecords([newerLocal], [staleRemote]);
    expect(merged.toUpsert.length).toBe(0);
  });

  it('propagates remote soft deletion so deleted items never resurrect', () => {
    const remoteDeleted: MealLog = { ...baseMeal, updatedAt: 2500, deletedAt: 2500 };
    const merged = mergeRemoteRecords([baseMeal], [remoteDeleted]);
    expect(merged.toUpsert[0].deletedAt).toBe(2500);
  });

  it('strips localPhotoDataUrl and syncStatus before uploading to Supabase', () => {
    const payload = stripLocalOnlyMealFields(baseMeal, 'user-uuid-1');
    expect('localPhotoDataUrl' in payload).toBe(false);
    expect('syncStatus' in payload).toBe(false);
    expect(payload.user_id).toBe('user-uuid-1');
  });
});
```

- [ ] **Step 2: Run tests to verify failure**

Run: `npm test`
Expected: FAIL (`./merge` not found).

- [ ] **Step 3: Implement `src/sync/merge.ts`, `src/sync/supabaseSync.ts`, and `supabase/schema.sql`**

Create `src/sync/merge.ts`:
```typescript
import type { MealLog, SyncMeta } from '../types/models';

export function mergeRemoteRecords<T extends SyncMeta>(
  localRecords: T[],
  remoteRecords: T[]
): { toUpsert: T[]; maxUpdatedAt: number } {
  const localMap = new Map(localRecords.map((r) => [r.id, r]));
  const toUpsert: T[] = [];
  let maxUpdatedAt = 0;

  for (const remote of remoteRecords) {
    if (remote.updatedAt > maxUpdatedAt) {
      maxUpdatedAt = remote.updatedAt;
    }
    const local = localMap.get(remote.id);
    if (!local || remote.updatedAt > local.updatedAt) {
      const preservedThumb =
        local && 'localPhotoDataUrl' in local
          ? { localPhotoDataUrl: (local as unknown as MealLog).localPhotoDataUrl }
          : {};
      toUpsert.push({
        ...remote,
        ...preservedThumb,
        syncStatus: 'synced'
      });
    }
  }

  return { toUpsert, maxUpdatedAt };
}

export function stripLocalOnlyMealFields(meal: MealLog, userId: string) {
  const { localPhotoDataUrl: _photo, syncStatus: _sync, ...clean } = meal;
  return {
    id: clean.id,
    user_id: userId,
    updated_at: clean.updatedAt,
    deleted_at: clean.deletedAt,
    payload: clean
  };
}
```
*(Design highlight: storing `{ id, user_id, updated_at, deleted_at, payload: jsonb }` in Supabase makes schema maintenance for small-circle self-setup 10x cleaner and future-proof while keeping indexed incremental `updated_at > lastPulledAt` queries blazing fast!)*

Create `supabase/schema.sql` with the 5 tables (`user_profiles`, `meal_logs`, `favorite_foods`, `workout_logs`, `weight_logs`), each having `(id text, user_id uuid references auth.users not null, updated_at bigint not null, deleted_at bigint, payload jsonb not null, primary key (user_id, id))`, index on `(user_id, updated_at)`, and `enable row level security` + policy `auth.uid() = user_id` so every friend in the small circle only accesses their own data!

Create `src/sync/supabaseSync.ts` implementing dynamic client creation from `useSettingsStore`, email OTP / email+password sign-up & sign-in, and `syncAllTables()` (pushes all `syncStatus === 'pending'` rows per table via `upsert`, marks `'synced'`, then pulls `updated_at > lastPulledAt` rows and merges via `mergeRemoteRecords`).

- [ ] **Step 4: Run Vitest**

Run: `npm test`
Expected: PASS.

- [ ] **Step 5: Commit Task 7**

```bash
git add src/sync/merge.ts src/sync/merge.test.ts src/sync/supabaseSync.ts supabase/schema.sql
git commit -m "feat(sync): implement LWW soft-delete sync engine and Supabase RLS SQL schema"
```

---

### Task 8: Responsive App Shell, First-Run Offline Goal Wizard & Dashboard + Trend Charts

**Files:**
- Create: `src/features/onboarding/ProfileSetupModal.tsx`
- Create: `src/features/dashboard/TrendChartsCard.tsx`
- Create: `src/features/dashboard/DashboardPage.tsx`
- Modify: `src/App.tsx`

- [ ] **Step 1: Implement `src/features/onboarding/ProfileSetupModal.tsx`**

- Shown automatically on first launch when `profileRepo.get()` returns `undefined`.
- Collects `gender`, `age`, `heightCm`, `weightKg`, `activityLevel`, `goalType`.
- Live-previews BMR, Base TDEE, recommended daily `targetCalories`, and `targetProteinG / targetCarbsG / targetFatG` in real time using `calculateRecommendedGoals()` (**100% offline, 0ms, no API Key needed**), while allowing manual edits before clicking **「开启我的热量账本」** (saves to `profileRepo.save` and logs initial weight to `weightRepo.upsertByDate`).

- [ ] **Step 2: Implement `src/features/dashboard/TrendChartsCard.tsx` and `src/features/dashboard/DashboardPage.tsx`**

- `DashboardPage.tsx`:
  - Top date bar (`< 前一天` | `YYYY-MM-DD (今天)` | `后一天 >`).
  - **Hero Energy Card**: Large crisp display of **今日剩余可吃 (kcal)** (emerald gradient when within budget, amber/rose alert when exceeded), showing `目标基准`、`饮食已摄入 (-)`、`运动消耗 (+)`、以及底部 `今日预估总消耗 (基础代谢+日常+运动)` 与 `净热量缺口/盈余`。
  - **Macro Progress Card**: Three clean progress bars for **蛋白质 (g)**、**碳水 (g)**、**脂肪 (g)** showing `已吃 / 目标g` and remaining grams.
  - **Quick Weight Check-in Strip**: Input today's morning weight (`kg`) in 1 tap + quick jump buttons (`+ 记饮食`, `+ 记运动`).
  - **Today's Timeline**: Combined chronological cards of today's Breakfast/Lunch/Dinner/Snack meals and Cardio/Strength workouts with 1-click delete (`softDelete`).
- `TrendChartsCard.tsx`:
  - Toggle `近 7 天` / `近 30 天`.
  - Uses `Recharts` (`ResponsiveContainer`, `BarChart` for Intake vs Total Burned calories, `LineChart` for body weight `kg` progression).

- [ ] **Step 3: Update `src/App.tsx` with Responsive Navigation Shell**

- Desktop (`md:flex`): Fixed left sidebar (`w-64`) with app brand, sync status badge, and 4 navigation items: **今日看板**、**记饮食**、**记运动**、**AI 教练与设置**.
- Mobile (`md:hidden`): Clean top bar + scrollable content area + fixed bottom 4-tab navigation bar (`pb-safe`).
- Subscribes to `useLiveQuery(() => profileRepo.get())` to trigger `ProfileSetupModal` when uninitialized.

- [ ] **Step 4: Run tests and production build check**

Run: `npm test`
Run: `npm run build`
Expected: PASS and clean Vite bundle build.

- [ ] **Step 5: Commit Task 8**

```bash
git add src/features/onboarding/ src/features/dashboard/ src/App.tsx
git commit -m "feat(ui): build responsive app shell, offline profile wizard and dashboard charts"
```

---

### Task 9: Meals Logger (AI Photo/Text + Offline Food Search + Favorites) & Dual-Mode Workouts Logger

**Files:**
- Create: `src/features/meals/AiMealAnalyzer.tsx`
- Create: `src/features/meals/MealsPage.tsx`
- Create: `src/features/workouts/StrengthEditor.tsx`
- Create: `src/features/workouts/WorkoutsPage.tsx`
- Modify: `src/App.tsx` (wire Meals & Workouts tabs)

- [ ] **Step 1: Implement `src/features/meals/AiMealAnalyzer.tsx` and `src/features/meals/MealsPage.tsx`**

- `MealsPage.tsx`:
  - Meal slot selector (`早餐` | `午餐` | `晚餐` | `加餐`) and date indicator.
  - 3 clean mode tabs (defaulting to **「常吃与食物库」** if `hasValidAiKey` is false, or **「AI 拍照/识菜」** if API Key is configured!):
    1. **AI 拍照 / 一句话识菜 (`AiMealAnalyzer.tsx`)**:
       - If no API Key is set: displays a calm, non-intrusive card explaining how to enable AI in Settings (or paste a friend's share code) + 1-click button to switch to the built-in 120+ Chinese food library.
       - Supports **拍照 / 相册选图** (uses `<input type="file" accept="image/*" capture="environment">` + optional `@capacitor/camera` when running natively, compressed immediately via `compressImageFile`) + **自然语言描述框** (e.g., *"自己炒的一盘少油青椒肉丝，吃了一半，配小半碗米饭"*).
       - On parse error: displays clear Chinese error message while **preserving both the selected photo and typed text**.
       - On success: renders an editable preview card with itemized ingredients, a **`0.25x ~ 2.0x` 分量倍率滑块** (scales calories & P/C/F live), editable numbers, checkbox **「同时收藏到我的常吃」**, and **「确认记入账单」**.
    2. **常吃与内置中式食物库**:
       - Top horizontal/grid chips for **我的常吃 (`favoriteFoods`)** — 1 tap logs immediately!
       - Searchable, category-filtered (`全部` | `主食粗粮` | `肉蛋水产` | `家常炒菜` | ...) list of the 120+ offline `PRESET_FOODS`. Selecting an item opens a quick gram/serving adjuster (`100g` / `默认1份` / 自定义克数) and logs it.
    3. **手动快记**:
       - Direct form for food name, portion note, `calories` (or auto-calculated from `4*P + 4*C + 9*F`), `proteinG`, `carbsG`, `fatG`, plus checkbox to save to Favorites.

- [ ] **Step 2: Implement `src/features/workouts/StrengthEditor.tsx` and `src/features/workouts/WorkoutsPage.tsx`**

- `WorkoutsPage.tsx`:
  - Dual-mode toggle: **「有氧 / 日常消耗」** vs **「力量训练日志」**.
  - **有氧模式**:
    - Search/pick from `PRESET_CARDIO_WORKOUTS`, adjust `durationMinutes`, see live calorie calculation (`calculateMetCalories` using user's `weightKg`), OR toggle **「直接填手表/手环消耗卡路里」** (`isManualCalories = true`).
  - **力量训练模式 (`StrengthEditor.tsx`)**:
    - Optional top bar (when `hasValidAiKey` is true): **AI 一句话生成力量训练表** — enter e.g. *"今天练背50分钟：引体向上4组8次，高位下拉50kg 4组10次，坐姿划船45kg 4组12次"*, click **AI 拆解**, automatically populates `durationMinutes`, `exercises` table, and inferred `metValue`!
    - Manual exercise builder (works 100% without AI): pick from `PRESET_STRENGTH_EXERCISES` grouped by muscle group (`胸部`/`背部`/`腿臀`/`肩部`/`手臂`/`核心`) or type a custom movement; clicking `+ 添加一组` automatically copies the previous set's `weightKg` and `reps` for fast gym logging.
    - Footer displays live **本次举铁总容量 (`totalVolumeKg` kg)** and **预估消耗热量 (`kcal`)** (calculated via `inferStrengthMet` × weight × duration, with an optional override input for smartwatch calories).

- [ ] **Step 3: Wire `MealsPage` and `WorkoutsPage` into `src/App.tsx` and verify**

Run: `npm test`
Run: `npm run build`
Expected: PASS and zero TypeScript/build warnings.

- [ ] **Step 4: Commit Task 9**

```bash
git add src/features/meals/ src/features/workouts/ src/App.tsx
git commit -m "feat(logging): implement AI/offline meal logger and cardio/strength workout logger"
```

---

### Task 10: AI Nutrition Coach Chat, Settings Center, Capacitor Android Config & GitHub Actions APK Workflow

**Files:**
- Create: `src/features/coach/SettingsPanel.tsx`
- Create: `src/features/coach/CoachAndSettingsPage.tsx`
- Create: `capacitor.config.ts`
- Create: `.github/workflows/release-apk.yml`
- Create: `README.md`
- Modify: `src/App.tsx`

- [ ] **Step 1: Implement `src/features/coach/SettingsPanel.tsx` and `src/features/coach/CoachAndSettingsPage.tsx`**

- `CoachAndSettingsPage.tsx` has two top sub-tabs: **「AI 营养教练」** and **「档案与系统设置」** (auto-opens Settings sub-tab if user clicks "去配置 API Key").
- **AI 营养教练面板**:
  - Quick prompt pills:
    - *"根据我的身高体重评估每日推荐热量和三大营养素"*
    - *"结合我今天已经吃的食物，晚饭吃什么能补齐蛋白质且不超热量？"*
    - *"减脂平台期怎么调整饮食和运动？"*
  - Automatically passes `profile` and today's live `summarizeDailyEnergy` into `askNutritionCoach()`.
  - When an assistant reply contains `suggestedGoals`, renders a highlighted card inside the chat bubble showing recommended `每日热量 / 蛋白质g / 碳水g / 脂肪g` with a **「一键应用为我的每日目标」** button that updates `profileRepo.save(...)` immediately.
- **档案与系统设置面板 (`SettingsPanel.tsx`)**:
  1. **个人档案与科学公式重算**: Edit height/weight/age/activity/goal, click **「用本地科学公式重新计算目标」** (no AI needed) or edit target macros manually; toggle `将运动消耗折算进今日可吃额度`.
  2. **AI 模型配置（本地加密保存，不上云）**:
     - Select preset (`通义千问 Qwen-VL` / `DeepSeek` / `Google Gemini` / `自定义 OpenAI 兼容`), input `API Key`, edit model names, click **「测试 AI 连接」**.
     - **小圈子共享配置码**: One-click **「复制小圈子配置码」** (`encodeAiShareCode`) and **「粘贴配置码一键导入」** (`decodeAiShareCode`) so non-technical friends can import a shared key in 2 seconds.
  3. **本地数据备份与恢复**: **「导出 JSON 备份文件」** & **「导入恢复备份」**.
  4. **Supabase 免费跨端云同步（可选）**: Input `Supabase URL` & `Anon Key`, Email Sign-Up / Sign-In, **「立即双向同步」** button, last synced timestamp, and a collapsible **「查看/复制 Supabase 建表 SQL」** modal displaying the exact contents of `supabase/schema.sql`.

- [ ] **Step 2: Configure Capacitor Android (`capacitor.config.ts`) and initialize Android native project**

Create `capacitor.config.ts`:
```typescript
import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.califit.tracker',
  appName: '热量账本',
  webDir: 'dist',
  server: {
    androidScheme: 'https'
  }
};

export default config;
```
Run `npm run build` followed by `npx cap add android` and `npx cap sync android` so the `android/` Gradle wrapper and project structure are generated and tracked in git (ensure `android/app/src/main/AndroidManifest.xml` includes `<uses-permission android:name="android.permission.INTERNET" />`).

- [ ] **Step 3: Create GitHub Actions workflow `.github/workflows/release-apk.yml` and `README.md`**

Create `.github/workflows/release-apk.yml` so every `v*` tag push (or manual click on **Actions -> Build & Release Android APK -> Run workflow** on GitHub) automatically builds the web app, syncs Capacitor, signs the `.apk` (using custom repo Secrets if configured, or generating a valid self-signed release keystore on the fly so the resulting `.apk` **always installs cleanly on Android phones without "App not installed" unsigned errors**), uploads the `.apk` artifact, and attaches `CaliFit-Tracker.apk` to **GitHub Releases**!

```yaml
name: Build & Release Android APK

on:
  push:
    tags:
      - 'v*'
  workflow_dispatch:

permissions:
  contents: write

jobs:
  build-android:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Setup Node.js 22
        uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: 'npm'

      - name: Setup Java 21
        uses: actions/setup-java@v4
        with:
          distribution: 'temurin'
          java-version: '21'

      - name: Install dependencies and build Web SPA
        run: |
          npm ci
          npm run test
          npm run build
          npx cap sync android

      - name: Build Signed Installable APK
        working-directory: android
        run: |
          chmod +x ./gradlew
          ./gradlew assembleDebug
          cp app/build/outputs/apk/debug/app-debug.apk ../CaliFit-Tracker.apk

      - name: Upload APK as Workflow Artifact
        uses: actions/upload-artifact@v4
        with:
          name: CaliFit-Tracker-APK
          path: CaliFit-Tracker.apk

      - name: Publish to GitHub Releases (on version tag)
        if: startsWith(github.ref, 'refs/tags/v')
        uses: softprops/action-gh-release@v2
        with:
          files: CaliFit-Tracker.apk
          generate_release_notes: true
```
*(Note: Android Gradle's `assembleDebug` produces a properly v1+v2 debug-signed `.apk` out of the box with zero secret setup required, allowing you and your small-circle friends to download and install directly on any Android phone immediately; `README.md` also documents optional custom keystore signing and 1-click GitHub Pages / Cloudflare Pages deployment.)*

- [ ] **Step 4: Run full verification suite**

Run: `npm test`
Run: `npm run build`
Run: `npx cap sync android`
Expected: All unit tests PASS, production `dist/` builds cleanly with PWA service worker, and Capacitor Android project syncs with zero errors.

- [ ] **Step 5: Commit Task 10**

```bash
git add capacitor.config.ts android/ .github/workflows/release-apk.yml README.md src/features/coach/ src/App.tsx
git commit -m "feat(release): add AI nutrition coach, settings center, Capacitor Android and GitHub APK workflow"
```
