import { describe, it, expect, beforeEach } from 'vitest';
import { loadAutoScrollSettings, saveAutoScrollSettings } from '../AutoScrollSettings';

const KEY = 'homepilot.autoScroll';

function createLocalStorageStub() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
  };
}

beforeEach(() => {
  (globalThis as { localStorage?: unknown }).localStorage = createLocalStorageStub();
});

describe('AutoScrollSettings', () => {
  it('defaults to 30s / normal / autoStartOnOpen=false when nothing is stored', () => {
    expect(loadAutoScrollSettings()).toEqual({
      interval: 30,
      amount: 'normal',
      autoStartOnOpen: false,
    });
  });

  it('accepts the old format without autoStartOnOpen and keeps interval/amount', () => {
    localStorage.setItem(KEY, JSON.stringify({ interval: 40, amount: 'large' }));

    expect(loadAutoScrollSettings()).toEqual({
      interval: 40,
      amount: 'large',
      autoStartOnOpen: false,
    });
  });

  it('round-trips the new format including autoStartOnOpen', () => {
    saveAutoScrollSettings({ interval: 20, amount: 'small', autoStartOnOpen: true });
    expect(loadAutoScrollSettings()).toEqual({
      interval: 20,
      amount: 'small',
      autoStartOnOpen: true,
    });

    saveAutoScrollSettings({ interval: 40, amount: 'large', autoStartOnOpen: false });
    expect(loadAutoScrollSettings()).toEqual({
      interval: 40,
      amount: 'large',
      autoStartOnOpen: false,
    });
  });

  it('falls back to defaults on broken values', () => {
    const defaults = { interval: 30, amount: 'normal', autoStartOnOpen: false };

    localStorage.setItem(KEY, '{not-json');
    expect(loadAutoScrollSettings()).toEqual(defaults);

    localStorage.setItem(KEY, JSON.stringify({ interval: 99, amount: 'large', autoStartOnOpen: true }));
    expect(loadAutoScrollSettings()).toEqual(defaults);

    localStorage.setItem(KEY, JSON.stringify({ interval: 40, amount: 'large', autoStartOnOpen: 'yes' }));
    expect(loadAutoScrollSettings()).toEqual(defaults);
  });
});
