import { describe, it, expect } from 'vitest';
import {
  selectLastViewedCandidate,
  resolveLastFileStartupAction,
} from '../LastViewedCandidate';

describe('selectLastViewedCandidate', () => {
  it('picks the newest of pointer, Local head, and Gateway head', () => {
    expect(
      selectLastViewedCandidate({
        pointer: { source: 'local', path: '/a.txt', lastViewedAt: 100 },
        localHead: { path: '/a.txt', lastViewedAt: 100 },
        gatewayHead: { path: 'C:\\b.txt', lastViewedAt: 200 },
      }),
    ).toEqual({ source: 'gateway', path: 'C:\\b.txt', lastViewedAt: 200 });

    expect(
      selectLastViewedCandidate({
        pointer: { source: 'gateway', path: 'C:\\b.txt', lastViewedAt: 100 },
        localHead: { path: '/a.txt', lastViewedAt: 300 },
        gatewayHead: { path: 'C:\\b.txt', lastViewedAt: 100 },
      }),
    ).toEqual({ source: 'local', path: '/a.txt', lastViewedAt: 300 });
  });

  it('prefers the pointer on a tie', () => {
    expect(
      selectLastViewedCandidate({
        pointer: { source: 'gateway', path: 'C:\\b.txt', lastViewedAt: 100 },
        localHead: { path: '/a.txt', lastViewedAt: 100 },
        gatewayHead: { path: 'C:\\b.txt', lastViewedAt: 100 },
      }),
    ).toEqual({ source: 'gateway', path: 'C:\\b.txt', lastViewedAt: 100 });
  });

  it('uses the Local head before the pointer existed (migration)', () => {
    expect(
      selectLastViewedCandidate({
        pointer: null,
        localHead: { path: '/a.txt', lastViewedAt: 100 },
        gatewayHead: undefined,
      }),
    ).toEqual({ source: 'local', path: '/a.txt', lastViewedAt: 100 });
  });

  it('returns null when nothing was viewed', () => {
    expect(
      selectLastViewedCandidate({ pointer: null, localHead: undefined, gatewayHead: undefined }),
    ).toBeNull();
  });
});

describe('resolveLastFileStartupAction', () => {
  it('opens a Local file even without a Gateway connection', () => {
    expect(
      resolveLastFileStartupAction({
        candidate: { source: 'local', path: '/a.txt', lastViewedAt: 100 },
        hasGateway: false,
      }),
    ).toEqual({ kind: 'open', source: 'local', path: '/a.txt', lastViewedAt: 100 });
  });

  it('opens a Gateway file when connected', () => {
    expect(
      resolveLastFileStartupAction({
        candidate: { source: 'gateway', path: 'C:\\b.txt', lastViewedAt: 100 },
        hasGateway: true,
      }),
    ).toEqual({ kind: 'open', source: 'gateway', path: 'C:\\b.txt', lastViewedAt: 100 });
  });

  it('goes Home when the last file was Gateway but it is unreachable', () => {
    expect(
      resolveLastFileStartupAction({
        candidate: { source: 'gateway', path: 'C:\\b.txt', lastViewedAt: 100 },
        hasGateway: false,
      }),
    ).toEqual({ kind: 'home' });
  });

  it('shows the reachable side History when there is no candidate', () => {
    expect(resolveLastFileStartupAction({ candidate: null, hasGateway: true })).toEqual({
      kind: 'history',
      source: 'gateway',
    });
    expect(resolveLastFileStartupAction({ candidate: null, hasGateway: false })).toEqual({
      kind: 'history',
      source: 'local',
    });
  });
});
