/**
 * Startup screen settings shared by the glasses (G2) and the PWA.
 *
 * Both surfaces offer the same five choices, but they are stored under
 * separate keys with separate defaults so changing one never affects
 * the other:
 * - G2:  `homepilot.g2StartupScreen`,  default 'explorer' (legacy)
 * - PWA: `homepilot.pwaStartupScreen`, default 'home' (the PWA has
 *   always started on Home, so existing users see no change)
 */

export type StartupScreen = 'explorer' | 'agent' | 'history' | 'home' | 'lastFile';

export type G2StartupScreen = StartupScreen;
export type PwaStartupScreen = StartupScreen;

export const G2_STARTUP_SCREEN_STORAGE_KEY = 'homepilot.g2StartupScreen';
export const PWA_STARTUP_SCREEN_STORAGE_KEY = 'homepilot.pwaStartupScreen';

export const DEFAULT_G2_STARTUP_SCREEN: G2StartupScreen = 'explorer';
export const DEFAULT_PWA_STARTUP_SCREEN: PwaStartupScreen = 'home';

function isStartupScreen(v: unknown): v is StartupScreen {
  return v === 'explorer' || v === 'agent' || v === 'history' || v === 'home' || v === 'lastFile';
}

function loadStartupScreen(key: string, fallback: StartupScreen): StartupScreen {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed: unknown = JSON.parse(raw);
    if (!isStartupScreen(parsed)) return fallback;
    return parsed;
  } catch {
    return fallback;
  }
}

function saveStartupScreen(key: string, screen: StartupScreen): void {
  try {
    localStorage.setItem(key, JSON.stringify(screen));
  } catch {
    // localStorage full or unavailable
  }
}

export function loadG2StartupScreen(): G2StartupScreen {
  return loadStartupScreen(G2_STARTUP_SCREEN_STORAGE_KEY, DEFAULT_G2_STARTUP_SCREEN);
}

export function saveG2StartupScreen(screen: G2StartupScreen): void {
  saveStartupScreen(G2_STARTUP_SCREEN_STORAGE_KEY, screen);
}

export function loadPwaStartupScreen(): PwaStartupScreen {
  return loadStartupScreen(PWA_STARTUP_SCREEN_STORAGE_KEY, DEFAULT_PWA_STARTUP_SCREEN);
}

export function savePwaStartupScreen(screen: PwaStartupScreen): void {
  saveStartupScreen(PWA_STARTUP_SCREEN_STORAGE_KEY, screen);
}

/**
 * Decide which page G2 Runtime should show at startup.
 * Falls back to the Explorer when the requested screen is unavailable
 * (no Gateway connection / no Agent controller) so the glasses always
 * land on a usable page.
 *
 * 'home' は既存値 (explorer/agent/history) と後方互換を保ちつつ追加した値。
 * Home はローカルファイルシステムのみで完結するため capability 条件を持たない。
 *
 * 'lastFile' はアプリ（Local）／自宅PC（Gateway）横断で最後に閲覧した
 * ファイルを開く値。最後が Local なら Gateway 未接続でも開けるため、
 * capability 条件を持たない（候補判定とフォールバックは Runtime 側）。
 * 旧版へ戻した場合は未知値として explorer にフォールバックするだけで、
 * 保存済み設定自体が消えることはない。
 */
export function resolveG2StartupPage(
  screen: G2StartupScreen,
  capabilities: { hasGateway: boolean; hasAgent: boolean },
): StartupScreen {
  if (screen === 'home') return 'home';
  if (screen === 'history' && capabilities.hasGateway) return 'history';
  if (screen === 'lastFile') return 'lastFile';
  if (screen === 'agent' && capabilities.hasAgent) return 'agent';
  return 'explorer';
}

/**
 * Decide which screen the PWA should show at startup.
 *
 * Explorer / Agent / History are home-PC (Gateway) screens on the PWA,
 * matching the glasses meaning of the same choices. Without a Gateway
 * connection they fall back to Home (the caller shows why); the stored
 * setting itself is never rewritten. 'lastFile' is decided by the
 * cross-source candidate logic, because the last viewed file may live
 * on the app side and open without a Gateway connection.
 */
export function resolvePwaStartupPage(
  screen: PwaStartupScreen,
  capabilities: { hasGateway: boolean },
): StartupScreen {
  if (screen === 'home') return 'home';
  if (screen === 'lastFile') return 'lastFile';
  if (!capabilities.hasGateway) return 'home';
  return screen;
}
