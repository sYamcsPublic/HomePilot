import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  StartupGeneration,
  StartupTimeoutError,
  withStartupTimeout,
} from '../PwaStartup';

afterEach(() => {
  vi.useRealTimers();
});

describe('StartupGeneration', () => {
  it('keeps the current generation until invalidated', () => {
    const guard = new StartupGeneration();
    const generation = guard.begin();
    expect(guard.isCurrent(generation)).toBe(true);
  });

  it('a user action invalidates an in-flight startup decision', () => {
    const guard = new StartupGeneration();
    const generation = guard.begin();
    guard.invalidate();
    expect(guard.isCurrent(generation)).toBe(false);
  });

  it('a later startup decision supersedes the earlier one', () => {
    const guard = new StartupGeneration();
    const first = guard.begin();
    const second = guard.begin();
    expect(guard.isCurrent(first)).toBe(false);
    expect(guard.isCurrent(second)).toBe(true);
  });
});

describe('withStartupTimeout', () => {
  it('resolves with the value when it finishes in time', async () => {
    await expect(withStartupTimeout(Promise.resolve(42), 1000)).resolves.toBe(42);
  });

  it('rejects with StartupTimeoutError when it takes too long', async () => {
    vi.useFakeTimers();
    const pending = withStartupTimeout(new Promise<number>(() => undefined), 1000);
    const assertion = expect(pending).rejects.toBeInstanceOf(StartupTimeoutError);
    await vi.advanceTimersByTimeAsync(1000);
    await assertion;
  });

  it('swallows a late rejection after the timeout decided', async () => {
    vi.useFakeTimers();
    let rejectLate: (error: Error) => void = () => undefined;
    const late = new Promise<number>((_resolve, reject) => {
      rejectLate = reject;
    });
    const pending = withStartupTimeout(late, 1000);
    const assertion = expect(pending).rejects.toBeInstanceOf(StartupTimeoutError);
    await vi.advanceTimersByTimeAsync(1000);
    await assertion;
    rejectLate(new Error('late failure'));
    await Promise.resolve();
  });
});
