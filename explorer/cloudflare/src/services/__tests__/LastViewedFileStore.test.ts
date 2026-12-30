import { describe, it, expect, beforeEach } from 'vitest';
import {
  loadLastViewedFile,
  recordLastViewedFile,
  clearLastViewedFileIfMatches,
} from '../LastViewedFileStore';

const KEY = 'homepilot.lastViewedFile';

function createLocalStorageStub(store: Map<string, string>) {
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

let store: Map<string, string>;

beforeEach(() => {
  store = new Map<string, string>();
  (globalThis as { localStorage?: unknown }).localStorage =
    createLocalStorageStub(store);
});

describe('LastViewedFileStore', () => {
  it('returns null when nothing is stored', () => {
    expect(loadLastViewedFile()).toBeNull();
  });

  it('round-trips a local pointer', () => {
    recordLastViewedFile({ source: 'local', path: '/memo.txt', lastViewedAt: 1000 });
    expect(loadLastViewedFile()).toEqual({
      source: 'local',
      path: '/memo.txt',
      lastViewedAt: 1000,
    });
    expect(JSON.parse(store.get(KEY)!)).toEqual({
      source: 'local',
      path: '/memo.txt',
      lastViewedAt: 1000,
    });
  });

  it('round-trips a gateway pointer and overwrites the previous one', () => {
    recordLastViewedFile({ source: 'local', path: '/memo.txt', lastViewedAt: 1000 });
    recordLastViewedFile({
      source: 'gateway',
      path: '/root/novel.txt',
      lastViewedAt: 2000,
    });
    expect(loadLastViewedFile()).toEqual({
      source: 'gateway',
      path: '/root/novel.txt',
      lastViewedAt: 2000,
    });
  });

  it('falls back to null on broken JSON', () => {
    store.set(KEY, '{not-json');
    expect(loadLastViewedFile()).toBeNull();
  });

  it('falls back to null on an unknown source', () => {
    store.set(
      KEY,
      JSON.stringify({ source: 'drive', path: '/a.txt', lastViewedAt: 1 }),
    );
    expect(loadLastViewedFile()).toBeNull();
  });

  it('falls back to null on a malformed entry', () => {
    store.set(KEY, JSON.stringify({ source: 'local', path: '', lastViewedAt: 1 }));
    expect(loadLastViewedFile()).toBeNull();
    store.set(
      KEY,
      JSON.stringify({ source: 'local', path: '/a.txt', lastViewedAt: 'now' }),
    );
    expect(loadLastViewedFile()).toBeNull();
  });

  it('clears the pointer only when source and path both match', () => {
    recordLastViewedFile({ source: 'local', path: '/memo.txt', lastViewedAt: 1000 });

    clearLastViewedFileIfMatches('gateway', '/memo.txt');
    expect(loadLastViewedFile()).not.toBeNull();

    clearLastViewedFileIfMatches('local', '/other.txt');
    expect(loadLastViewedFile()).not.toBeNull();

    clearLastViewedFileIfMatches('local', '/memo.txt');
    expect(loadLastViewedFile()).toBeNull();
    expect(store.has(KEY)).toBe(false);
  });
});
