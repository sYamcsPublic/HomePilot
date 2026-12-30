const STORAGE_KEY = 'homepilot.autoScroll';

export type AutoScrollInterval = 20 | 30 | 40;
export type AutoScrollAmount = 'small' | 'normal' | 'large';

export interface AutoScrollSettings {
  interval: AutoScrollInterval;
  amount: AutoScrollAmount;
  /** Start auto scroll as soon as a file is opened. Default: false. */
  autoStartOnOpen: boolean;
}

const DEFAULT_SETTINGS: AutoScrollSettings = {
  interval: 30,
  amount: 'normal',
  autoStartOnOpen: false,
};

function isAutoScrollInterval(v: unknown): v is AutoScrollInterval {
  return v === 20 || v === 30 || v === 40;
}

function isAutoScrollAmount(v: unknown): v is AutoScrollAmount {
  return v === 'small' || v === 'normal' || v === 'large';
}

function isAutoScrollSettings(obj: unknown): obj is AutoScrollSettings {
  if (typeof obj !== 'object' || obj === null) return false;
  const s = obj as Record<string, unknown>;
  return (
    isAutoScrollInterval(s.interval) &&
    isAutoScrollAmount(s.amount) &&
    // Old stored settings have no autoStartOnOpen yet; accept them so the
    // existing interval/amount survive the migration (treated as false).
    (s.autoStartOnOpen === undefined || typeof s.autoStartOnOpen === 'boolean')
  );
}

export function loadAutoScrollSettings(): AutoScrollSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw);
    if (!isAutoScrollSettings(parsed)) return { ...DEFAULT_SETTINGS };
    return { ...DEFAULT_SETTINGS, ...parsed };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveAutoScrollSettings(settings: AutoScrollSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // localStorage full or unavailable
  }
}
