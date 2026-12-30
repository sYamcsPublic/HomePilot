import { describe, it, expect } from 'vitest';
import {
  connectionKeyFor,
  shouldConnect,
  shouldLoadAfterConnect,
  shouldRefetchOnShow,
  nextFetchedKeyAfterResult,
  sessionListDisplay,
} from '../AgentSessionAutoLoad';

describe('connectionKeyFor', () => {
  it('returns null until both url and token are present', () => {
    expect(connectionKeyFor('', '')).toBeNull();
    expect(connectionKeyFor('https://gw.example', '')).toBeNull();
    expect(connectionKeyFor('', 'token')).toBeNull();
  });

  it('changes when either the url or the token changes', () => {
    const key = connectionKeyFor('https://gw.example', 'token-a');
    expect(key).not.toBeNull();
    expect(connectionKeyFor('https://gw.example', 'token-a')).toBe(key);
    expect(connectionKeyFor('https://other.example', 'token-a')).not.toBe(key);
    expect(connectionKeyFor('https://gw.example', 'token-b')).not.toBe(key);
  });
});

describe('shouldConnect', () => {
  it('connects when connection info first arrives', () => {
    expect(shouldConnect({ connectionKey: 'k1', connectedKey: null })).toBe(true);
  });

  it('does not reconnect for the same connection', () => {
    expect(shouldConnect({ connectionKey: 'k1', connectedKey: 'k1' })).toBe(false);
  });

  it('reconnects when the connection changes', () => {
    expect(shouldConnect({ connectionKey: 'k2', connectedKey: 'k1' })).toBe(true);
  });

  it('does not connect without connection info', () => {
    expect(shouldConnect({ connectionKey: null, connectedKey: null })).toBe(false);
    expect(shouldConnect({ connectionKey: null, connectedKey: 'k1' })).toBe(false);
  });
});

describe('shouldLoadAfterConnect', () => {
  const base = { connectionKey: 'k1', connectedKey: 'k1', fetchedKey: null, inFlightKey: null };

  it('loads once connected and not yet fetched', () => {
    expect(shouldLoadAfterConnect(base)).toBe(true);
  });

  it('does not load before connecting', () => {
    expect(shouldLoadAfterConnect({ ...base, connectedKey: null })).toBe(false);
    expect(shouldLoadAfterConnect({ ...base, connectionKey: null, connectedKey: null })).toBe(false);
  });

  it('does not load twice for the same connection', () => {
    expect(shouldLoadAfterConnect({ ...base, fetchedKey: 'k1' })).toBe(false);
    expect(shouldLoadAfterConnect({ ...base, inFlightKey: 'k1' })).toBe(false);
  });

  it('loads again after the connection changes', () => {
    expect(
      shouldLoadAfterConnect({ connectionKey: 'k2', connectedKey: 'k2', fetchedKey: 'k1', inFlightKey: null }),
    ).toBe(true);
  });
});

describe('shouldRefetchOnShow', () => {
  it('refetches on the hidden -> shown transition', () => {
    expect(shouldRefetchOnShow({ becameVisible: true, connectionKey: 'k1', inFlightKey: null })).toBe(true);
  });

  it('does not refetch on plain re-renders', () => {
    expect(shouldRefetchOnShow({ becameVisible: false, connectionKey: 'k1', inFlightKey: null })).toBe(false);
  });

  it('does not refetch without a connection or while already loading', () => {
    expect(shouldRefetchOnShow({ becameVisible: true, connectionKey: null, inFlightKey: null })).toBe(false);
    expect(shouldRefetchOnShow({ becameVisible: true, connectionKey: 'k1', inFlightKey: 'k1' })).toBe(false);
  });
});

describe('nextFetchedKeyAfterResult', () => {
  it('marks the key as fetched on success', () => {
    expect(
      nextFetchedKeyAfterResult({ key: 'k1', success: true, connectedKey: 'k1', currentFetchedKey: null }),
    ).toBe('k1');
  });

  it('does not mark a failed load as fetched, so it can retry', () => {
    expect(
      nextFetchedKeyAfterResult({ key: 'k1', success: false, connectedKey: 'k1', currentFetchedKey: null }),
    ).toBeNull();
    expect(
      nextFetchedKeyAfterResult({ key: 'k1', success: false, connectedKey: 'k1', currentFetchedKey: 'k1' }),
    ).toBeNull();
  });

  it('ignores a stale result from an old connection', () => {
    expect(
      nextFetchedKeyAfterResult({ key: 'k1', success: true, connectedKey: 'k2', currentFetchedKey: null }),
    ).toBeNull();
    expect(
      nextFetchedKeyAfterResult({ key: 'k1', success: false, connectedKey: 'k2', currentFetchedKey: 'k2' }),
    ).toBe('k2');
  });
});

describe('sessionListDisplay', () => {
  it('shows loading before the first load finishes', () => {
    expect(sessionListDisplay({ itemCount: 0, isLoading: false, hasLoaded: false, loadFailed: false })).toBe('loading');
    expect(sessionListDisplay({ itemCount: 0, isLoading: true, hasLoaded: false, loadFailed: false })).toBe('loading');
  });

  it('shows empty only after a successful load with zero sessions', () => {
    expect(sessionListDisplay({ itemCount: 0, isLoading: false, hasLoaded: true, loadFailed: false })).toBe('empty');
  });

  it('shows error instead of empty when the load failed', () => {
    expect(sessionListDisplay({ itemCount: 0, isLoading: false, hasLoaded: false, loadFailed: true })).toBe('error');
    expect(sessionListDisplay({ itemCount: 0, isLoading: false, hasLoaded: true, loadFailed: true })).toBe('error');
  });

  it('keeps existing items during and after a failed refetch', () => {
    expect(sessionListDisplay({ itemCount: 3, isLoading: true, hasLoaded: true, loadFailed: false })).toBe('list');
    expect(sessionListDisplay({ itemCount: 3, isLoading: false, hasLoaded: true, loadFailed: true })).toBe('list');
  });
});
