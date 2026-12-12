import { beforeEach, describe, expect, it } from 'vitest';
import {
  AI_PROVIDER_PRESETS,
  decodeAiShareCode,
  encodeAiShareCode,
  hasValidAiKey,
  useSettingsStore
} from './settingsStore';

const STORAGE_KEY = 'califit_local_settings_v1';

describe('Settings Store & Small-Circle AI Share Code', () => {
  beforeEach(() => {
    localStorage.clear();
    useSettingsStore.getState().resetAiConfig();
    useSettingsStore.getState().updateSyncConfig({
      supabaseUrl: '',
      supabaseAnonKey: '',
      lastPulledAt: 0
    });
    localStorage.clear();
  });

  it('reports hasValidAiKey false by default and true only when trimmed key length >= 8', () => {
    expect(hasValidAiKey(useSettingsStore.getState().settings.ai)).toBe(false);
    expect(
      hasValidAiKey({
        ...AI_PROVIDER_PRESETS.qwen,
        apiKey: '  1234567  '
      })
    ).toBe(false);
    expect(
      hasValidAiKey({
        ...AI_PROVIDER_PRESETS.qwen,
        apiKey: '  12345678  '
      })
    ).toBe(true);
  });

  it('encodes and decodes UTF-8 AI config share codes cleanly with or without prefix', () => {
    const sample = {
      ...AI_PROVIDER_PRESETS.qwen,
      apiKey: 'sk-test-friend-circle-key-123'
    };
    const code = encodeAiShareCode(sample);
    expect(code.startsWith('CALIFIT-AI:')).toBe(true);

    const decoded = decodeAiShareCode(`  ${code}  `);
    expect(decoded).toEqual(sample);
    expect(decoded.presetName).toBe(AI_PROVIDER_PRESETS.qwen.presetName);
    expect(decoded.apiKey).toBe('sk-test-friend-circle-key-123');
    expect(decoded.visionModel).toBe(AI_PROVIDER_PRESETS.qwen.visionModel);

    const rawPayload = code.slice('CALIFIT-AI:'.length);
    const decodedWithoutPrefix = decodeAiShareCode(rawPayload);
    expect(decodedWithoutPrefix).toEqual(sample);
  });

  it('throws on malformed share code or invalid payload such as short apiKey', () => {
    expect(() => decodeAiShareCode('CALIFIT-AI:not-valid-base64!!!')).toThrow();
    expect(() => decodeAiShareCode('')).toThrow();

    const shortKeyCode = encodeAiShareCode({
      ...AI_PROVIDER_PRESETS.deepseek,
      apiKey: 'short'
    });
    expect(() => decodeAiShareCode(shortKeyCode)).toThrow();
  });

  it('persists updateAiConfig, resetAiConfig, and updateSyncConfig to localStorage', () => {
    useSettingsStore.getState().updateAiConfig({
      ...AI_PROVIDER_PRESETS.gemini,
      apiKey: 'AIzaSyTestKey12345'
    });

    const afterAiUpdate = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
    expect(afterAiUpdate.ai.provider).toBe('gemini');
    expect(afterAiUpdate.ai.apiKey).toBe('AIzaSyTestKey12345');
    expect(hasValidAiKey(useSettingsStore.getState().settings.ai)).toBe(true);

    useSettingsStore.getState().updateSyncConfig({
      supabaseUrl: 'https://demo.supabase.co',
      supabaseAnonKey: 'anon-key-123',
      lastPulledAt: 1700000000000
    });

    const afterSyncUpdate = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
    expect(afterSyncUpdate.sync).toEqual({
      supabaseUrl: 'https://demo.supabase.co',
      supabaseAnonKey: 'anon-key-123',
      lastPulledAt: 1700000000000
    });

    useSettingsStore.getState().resetAiConfig();

    const afterReset = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
    expect(afterReset.ai.apiKey).toBe('');
    expect(afterReset.ai.presetName).toBe(AI_PROVIDER_PRESETS.qwen.presetName);
    expect(afterReset.sync.supabaseUrl).toBe('https://demo.supabase.co');
    expect(hasValidAiKey(useSettingsStore.getState().settings.ai)).toBe(false);
  });
});
