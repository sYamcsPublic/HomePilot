import { describe, it, expect, beforeEach } from 'vitest';
import {
  loadG2StartupScreen,
  saveG2StartupScreen,
  loadPwaStartupScreen,
  savePwaStartupScreen,
  resolvePwaStartupPage,
  DEFAULT_PWA_STARTUP_SCREEN,
  type StartupScreen,
} from '../StartupScreenSettings';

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

describe('PWA startup screen persistence', () => {
  it('defaults to home when nothing is stored (existing behaviour)', () => {
    expect(loadPwaStartupScreen()).toBe('home');
    expect(DEFAULT_PWA_STARTUP_SCREEN).toBe('home');
  });

  it('round-trips all supported screens', () => {
    const screens: StartupScreen[] = ['home', 'explorer', 'agent', 'history', 'lastFile'];
    for (const screen of screens) {
      savePwaStartupScreen(screen);
      expect(loadPwaStartupScreen()).toBe(screen);
    }
  });

  it('falls back to home on invalid JSON', () => {
    localStorage.setItem('homepilot.pwaStartupScreen', '{not-json');
    expect(loadPwaStartupScreen()).toBe('home');
  });

  it('falls back to home on unknown value', () => {
    localStorage.setItem('homepilot.pwaStartupScreen', JSON.stringify('invalid'));
    expect(loadPwaStartupScreen()).toBe('home');
  });

  it('does not interfere with the G2 startup screen', () => {
    savePwaStartupScreen('lastFile');
    expect(loadG2StartupScreen()).toBe('explorer');
    saveG2StartupScreen('agent');
    expect(loadPwaStartupScreen()).toBe('lastFile');
    expect(loadG2StartupScreen()).toBe('agent');
  });
});

describe('resolvePwaStartupPage', () => {
  it('returns home for the home setting regardless of Gateway', () => {
    expect(resolvePwaStartupPage('home', { hasGateway: true })).toBe('home');
    expect(resolvePwaStartupPage('home', { hasGateway: false })).toBe('home');
  });

  it('returns Gateway screens when the Gateway is available', () => {
    expect(resolvePwaStartupPage('explorer', { hasGateway: true })).toBe('explorer');
    expect(resolvePwaStartupPage('agent', { hasGateway: true })).toBe('agent');
    expect(resolvePwaStartupPage('history', { hasGateway: true })).toBe('history');
  });

  it('falls back to home for Gateway screens without a connection', () => {
    expect(resolvePwaStartupPage('explorer', { hasGateway: false })).toBe('home');
    expect(resolvePwaStartupPage('agent', { hasGateway: false })).toBe('home');
    expect(resolvePwaStartupPage('history', { hasGateway: false })).toBe('home');
  });

  it('returns lastFile regardless of Gateway (app side may still open)', () => {
    expect(resolvePwaStartupPage('lastFile', { hasGateway: true })).toBe('lastFile');
    expect(resolvePwaStartupPage('lastFile', { hasGateway: false })).toBe('lastFile');
  });
});
