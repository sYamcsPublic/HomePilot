import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  classifyReachabilityError,
  formatElapsed,
  resolverForAttempt,
  waitForTunnelReachability,
} from '../tunnel-reachability.js';

function fakeClock() {
  let currentMs = 0;
  const sleeps = [];
  return {
    sleeps,
    now: () => currentMs,
    sleep: async (ms) => {
      sleeps.push(ms);
      currentMs += ms;
    },
  };
}

function dnsError() {
  const err = new Error('getaddrinfo ENOTFOUND example.trycloudflare.com');
  err.code = 'ENOTFOUND';
  return err;
}

test('becomes ready after a few failures', async () => {
  const clock = fakeClock();
  let calls = 0;
  const result = await waitForTunnelReachability({
    check: async () => {
      calls += 1;
      if (calls < 3) throw dnsError();
    },
    timeoutMs: 1_800_000,
    now: clock.now,
    sleep: clock.sleep,
  });

  assert.equal(result.ready, true);
  assert.equal(result.reason, 'ready');
  assert.equal(result.attempts, 3);
  assert.deepEqual(clock.sleeps, [5_000, 5_000]);
});

test('times out at the deadline and reports the last error kind', async () => {
  const clock = fakeClock();
  const result = await waitForTunnelReachability({
    check: async () => {
      throw dnsError();
    },
    timeoutMs: 12_000,
    intervalMs: 5_000,
    slowAfterMs: 180_000,
    milestoneMs: 0,
    progressIntervalMs: 0,
    now: clock.now,
    sleep: clock.sleep,
  });

  assert.equal(result.ready, false);
  assert.equal(result.reason, 'timeout');
  assert.equal(result.lastErrorKind, 'DNS ENOTFOUND');
  assert.equal(result.elapsedMs, 12_000);
});

test('uses the slower interval after the slow threshold', async () => {
  const clock = fakeClock();
  let calls = 0;
  const result = await waitForTunnelReachability({
    check: async () => {
      calls += 1;
      if (calls < 5) throw dnsError();
    },
    timeoutMs: 1_800_000,
    intervalMs: 5_000,
    slowIntervalMs: 15_000,
    slowAfterMs: 10_000,
    milestoneMs: 0,
    progressIntervalMs: 0,
    now: clock.now,
    sleep: clock.sleep,
  });

  assert.equal(result.ready, true);
  assert.deepEqual(clock.sleeps, [5_000, 5_000, 15_000, 15_000]);
});

test('emits one milestone and periodic progress, not one per attempt', async () => {
  const clock = fakeClock();
  const events = [];
  const result = await waitForTunnelReachability({
    check: async () => {
      throw dnsError();
    },
    timeoutMs: 20_000,
    intervalMs: 1_000,
    slowIntervalMs: 1_000,
    slowAfterMs: 0,
    milestoneMs: 3_000,
    progressIntervalMs: 5_000,
    onEvent: (event) => events.push(event),
    now: clock.now,
    sleep: clock.sleep,
  });

  assert.equal(result.reason, 'timeout');
  const milestones = events.filter((e) => e.type === 'milestone');
  const progress = events.filter((e) => e.type === 'progress');
  assert.equal(milestones.length, 1);
  assert.equal(milestones[0].lastErrorKind, 'DNS ENOTFOUND');
  assert.deepEqual(progress.map((e) => e.elapsedMs), [5_000, 10_000, 15_000]);
});

test('emits 3 minute and 15 minute milestones within a 30 minute wait', async () => {
  const clock = fakeClock();
  const events = [];
  const result = await waitForTunnelReachability({
    check: async () => {
      throw dnsError();
    },
    timeoutMs: 1_800_000,
    intervalMs: 60_000,
    slowIntervalMs: 60_000,
    slowAfterMs: 180_000,
    milestoneMs: [180_000, 900_000],
    progressIntervalMs: 0,
    onEvent: (event) => events.push(event),
    now: clock.now,
    sleep: clock.sleep,
  });

  assert.equal(result.reason, 'timeout');
  assert.equal(result.elapsedMs, 1_800_000);
  const milestones = events.filter((e) => e.type === 'milestone');
  assert.deepEqual(milestones.map((e) => e.milestoneMs), [180_000, 900_000]);
  assert.deepEqual(milestones.map((e) => e.elapsedMs), [180_000, 900_000]);
  assert.ok(milestones.every((e) => e.lastErrorKind === 'DNS ENOTFOUND'));
});

test('alternates DNS resolvers per attempt', async () => {
  const resolvers = ['1.1.1.1', '8.8.8.8'];
  assert.equal(resolverForAttempt(resolvers, 0), '1.1.1.1');
  assert.equal(resolverForAttempt(resolvers, 1), '8.8.8.8');
  assert.equal(resolverForAttempt(resolvers, 2), '1.1.1.1');
  assert.equal(resolverForAttempt([], 0), null);

  const clock = fakeClock();
  const used = [];
  let calls = 0;
  await waitForTunnelReachability({
    check: async (attempt) => {
      used.push(resolverForAttempt(resolvers, attempt));
      calls += 1;
      if (calls < 4) throw dnsError();
    },
    timeoutMs: 1_800_000,
    now: clock.now,
    sleep: clock.sleep,
  });
  assert.deepEqual(used, ['1.1.1.1', '8.8.8.8', '1.1.1.1', '8.8.8.8']);
});

test('does not retry once shutdown starts', async () => {
  const clock = fakeClock();
  let stopped = false;
  let calls = 0;
  const result = await waitForTunnelReachability({
    check: async () => {
      calls += 1;
      stopped = true;
      throw dnsError();
    },
    timeoutMs: 1_800_000,
    isStopped: () => stopped,
    now: clock.now,
    sleep: clock.sleep,
  });

  assert.equal(result.ready, false);
  assert.equal(result.reason, 'stopped');
  assert.equal(calls, 1);
  assert.deepEqual(clock.sleeps, []);
});

test('classifies error kinds without leaking messages', () => {
  assert.equal(classifyReachabilityError(dnsError()), 'DNS ENOTFOUND');
  assert.equal(classifyReachabilityError(Object.assign(new Error('x'), { kind: 'HTTP 530' })), 'HTTP 530');
  assert.equal(classifyReachabilityError(Object.assign(new Error('x'), { kind: 'timeout' })), 'timeout');
  assert.equal(classifyReachabilityError(new Error('Bearer secret-token')), 'request failed');
  assert.equal(classifyReachabilityError(null), 'unknown error');
});

test('formats elapsed time', () => {
  assert.equal(formatElapsed(5_000), '5s');
  assert.equal(formatElapsed(65_000), '1m 05s');
  assert.equal(formatElapsed(900_000), '15m 00s');
  assert.equal(formatElapsed(1_800_000), '30m 00s');
});
