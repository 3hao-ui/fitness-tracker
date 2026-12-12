import { create } from 'zustand';
import { z } from 'zod';
import type { AiConfig, LocalSettings, SupabaseSyncConfig } from '../types/models';

const STORAGE_KEY = 'califit_local_settings_v1';
const SHARE_CODE_PREFIX = 'CALIFIT-AI:';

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
  apiKey: z.string().trim().min(8),
  textModel: z.string().min(1),
  visionModel: z.string()
});

export function encodeAiShareCode(ai: AiConfig): string {
  const bytes = new TextEncoder().encode(JSON.stringify(ai));
  let binary = '';
  bytes.forEach((b) => {
    binary += String.fromCharCode(b);
  });
  return `${SHARE_CODE_PREFIX}${btoa(binary)}`;
}

export function decodeAiShareCode(code: string): AiConfig {
  const trimmed = code.trim();
  const payload = trimmed.startsWith(SHARE_CODE_PREFIX)
    ? trimmed.slice(SHARE_CODE_PREFIX.length)
    : trimmed;
  if (!payload) {
    throw new Error('Empty AI share code');
  }
  const binary = atob(payload);
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  const json: unknown = JSON.parse(new TextDecoder().decode(bytes));
  return AiShareSchema.parse(json);
}

function loadStoredSettings(): LocalSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        ai: { ...DEFAULT_SETTINGS.ai },
        sync: { ...DEFAULT_SETTINGS.sync }
      };
    }
    const parsed = JSON.parse(raw) as Partial<LocalSettings> | null;
    if (!parsed || typeof parsed !== 'object') {
      return {
        ai: { ...DEFAULT_SETTINGS.ai },
        sync: { ...DEFAULT_SETTINGS.sync }
      };
    }
    return {
      ai: { ...DEFAULT_SETTINGS.ai, ...(parsed.ai ?? {}) },
      sync: { ...DEFAULT_SETTINGS.sync, ...(parsed.sync ?? {}) }
    };
  } catch {
    return {
      ai: { ...DEFAULT_SETTINGS.ai },
      sync: { ...DEFAULT_SETTINGS.sync }
    };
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
