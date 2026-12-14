import { DONGDU_LESSONS } from '../data/dongduData';

export type StandaloneQuizMode = 'ja_to_vi' | 'vi_to_ja' | 'kanji_hanviet';

export interface StandaloneConfig {
  site_url: string;
  lessons: number[];
  interval_secs: number;
  quiz_mode: StandaloneQuizMode;
  auto_speak: boolean;
  sound_effects: boolean;
  theme: 'zen-light' | 'zen-dark';
}

export interface StandaloneConfigResponse {
  config: StandaloneConfig;
  config_path: string;
}

export const DEFAULT_STANDALONE_CONFIG: StandaloneConfig = {
  site_url: 'http://localhost:5173',
  lessons: DONGDU_LESSONS.map((l) => l.metadata.lesson),
  interval_secs: 300,
  quiz_mode: 'ja_to_vi',
  auto_speak: true,
  sound_effects: true,
  theme: 'zen-light',
};

const BROWSER_FALLBACK_KEY = 'xkld-standalone-browser-config-v1';

interface TauriGlobal {
  core?: {
    invoke: <T = unknown>(cmd: string, args?: Record<string, unknown>) => Promise<T>;
  };
  event?: {
    listen: <T = unknown>(
      event: string,
      handler: (event: { payload: T }) => void
    ) => Promise<() => void>;
  };
}

function getTauri(): TauriGlobal | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as { __TAURI__?: TauriGlobal };
  return win.__TAURI__?.core ? win.__TAURI__ : null;
}

export function isTauriStandalone(): boolean {
  return Boolean(getTauri());
}

function loadBrowserFallback(): StandaloneConfigResponse {
  try {
    const raw = localStorage.getItem(BROWSER_FALLBACK_KEY);
    const parsed = raw ? (JSON.parse(raw) as Partial<StandaloneConfig>) : {};
    return {
      config: { ...DEFAULT_STANDALONE_CONFIG, ...parsed },
      config_path: 'Browser preview (localStorage)',
    };
  } catch {
    return {
      config: DEFAULT_STANDALONE_CONFIG,
      config_path: 'Browser preview (localStorage)',
    };
  }
}

export async function getStandaloneConfig(): Promise<StandaloneConfigResponse> {
  const tauri = getTauri();
  if (!tauri?.core) {
    return loadBrowserFallback();
  }
  return await tauri.core.invoke<StandaloneConfigResponse>('get_config');
}

export async function saveStandaloneConfig(
  config: StandaloneConfig
): Promise<StandaloneConfigResponse> {
  const tauri = getTauri();
  if (!tauri?.core) {
    localStorage.setItem(BROWSER_FALLBACK_KEY, JSON.stringify(config));
    return { config, config_path: 'Browser preview (localStorage)' };
  }
  return await tauri.core.invoke<StandaloneConfigResponse>('save_config', { config });
}

export async function finishCardAndSchedule(delaySecs?: number): Promise<void> {
  const tauri = getTauri();
  if (!tauri?.core) return;
  await tauri.core.invoke('finish_card_and_schedule', { delaySecs: delaySecs ?? null });
}

export async function openConfigPage(): Promise<void> {
  const tauri = getTauri();
  if (!tauri?.core) {
    window.location.assign('/?mode=config');
    return;
  }
  await tauri.core.invoke('open_config_page');
}

export async function openPopupPage(): Promise<void> {
  const tauri = getTauri();
  if (!tauri?.core) {
    window.location.assign('/?mode=popup');
    return;
  }
  await tauri.core.invoke('open_popup_page');
}

export async function onPopupTriggered(handler: () => void): Promise<() => void> {
  const tauri = getTauri();
  if (!tauri?.event) return () => { };
  return await tauri.event.listen('popup-triggered', () => handler());
}

export async function onConfigUpdated(
  handler: (resp: StandaloneConfigResponse) => void
): Promise<() => void> {
  const tauri = getTauri();
  if (!tauri?.event) return () => { };
  return await tauri.event.listen<StandaloneConfigResponse>('config-updated', (e) =>
    handler(e.payload)
  );
}
