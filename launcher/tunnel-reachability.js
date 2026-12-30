// Quick Tunnel reachability waiting logic for the HomePilot launcher.
//
// Quick Tunnel hostnames can take several minutes to appear in DNS even
// after cloudflared has registered the tunnel connection. Restarting
// cloudflared issues a new hostname and restarts that wait, so the launcher
// keeps checking the same URL for up to the configured timeout instead of
// giving up after a few minutes.

export function classifyReachabilityError(err) {
  if (!err) return 'unknown error';
  if (typeof err.kind === 'string' && err.kind) return err.kind;
  const code = typeof err.code === 'string' ? err.code : '';
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN' || code === 'ENODATA') {
    return `DNS ${code}`;
  }
  if (code) return code;
  if (err.name === 'AbortError') return 'timeout';
  return 'request failed';
}

export function resolverForAttempt(resolvers, attempt) {
  if (!Array.isArray(resolvers) || resolvers.length === 0) return null;
  return resolvers[attempt % resolvers.length];
}

export function formatElapsed(elapsedMs) {
  const totalSeconds = Math.max(0, Math.floor(elapsedMs / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  if (minutes === 0) return `${seconds}s`;
  return `${minutes}m ${String(seconds).padStart(2, '0')}s`;
}

const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Repeatedly run `check(attempt)` until it succeeds, the timeout elapses,
 * or `isStopped()` reports shutdown.
 *
 * Options:
 * - check(attempt): async reachability probe; resolve = reachable.
 * - timeoutMs: overall deadline measured from the first attempt.
 * - intervalMs: delay after a failed attempt while elapsed < slowAfterMs.
 * - slowIntervalMs: delay after a failed attempt once elapsed >= slowAfterMs.
 * - slowAfterMs: when to switch to the slower interval.
 * - milestoneMs: emit a 'milestone' event once elapsed reaches each value
 *   (a single number or an array of numbers).
 * - progressIntervalMs: emit a 'progress' event at most this often.
 * - isStopped(): return true to stop retrying (shutdown in progress).
 * - onEvent(event): receives { type, elapsedMs, lastErrorKind, attempt }.
 * - now(), sleep(ms): injectable clock for tests.
 */
export async function waitForTunnelReachability({
  check,
  timeoutMs,
  intervalMs = 5_000,
  slowIntervalMs = 15_000,
  slowAfterMs = 180_000,
  milestoneMs = 180_000,
  progressIntervalMs = 60_000,
  isStopped = () => false,
  onEvent = () => {},
  now = Date.now,
  sleep = defaultSleep,
}) {
  const startedAt = now();
  let attempt = 0;
  let lastErrorKind = null;
  const milestonesMs = [...new Set(
    (Array.isArray(milestoneMs) ? milestoneMs : [milestoneMs])
      .filter((ms) => typeof ms === 'number' && ms > 0),
  )].sort((a, b) => a - b);
  let nextMilestoneIndex = 0;
  let nextProgressAtMs = progressIntervalMs;

  for (;;) {
    if (isStopped()) {
      return { ready: false, reason: 'stopped', attempts: attempt, elapsedMs: now() - startedAt, lastErrorKind };
    }
    const elapsedBeforeMs = now() - startedAt;
    if (attempt > 0 && elapsedBeforeMs >= timeoutMs) {
      return { ready: false, reason: 'timeout', attempts: attempt, elapsedMs: elapsedBeforeMs, lastErrorKind };
    }

    try {
      await check(attempt);
      return { ready: true, reason: 'ready', attempts: attempt + 1, elapsedMs: now() - startedAt, lastErrorKind };
    } catch (err) {
      lastErrorKind = classifyReachabilityError(err);
    }
    attempt += 1;

    if (isStopped()) {
      return { ready: false, reason: 'stopped', attempts: attempt, elapsedMs: now() - startedAt, lastErrorKind };
    }

    const elapsedMs = now() - startedAt;
    if (elapsedMs >= timeoutMs) {
      return { ready: false, reason: 'timeout', attempts: attempt, elapsedMs, lastErrorKind };
    }

    while (nextMilestoneIndex < milestonesMs.length && elapsedMs >= milestonesMs[nextMilestoneIndex]) {
      onEvent({ type: 'milestone', milestoneMs: milestonesMs[nextMilestoneIndex], elapsedMs, lastErrorKind, attempt });
      nextMilestoneIndex += 1;
    }
    if (progressIntervalMs > 0 && elapsedMs >= nextProgressAtMs) {
      onEvent({ type: 'progress', elapsedMs, lastErrorKind, attempt });
      while (nextProgressAtMs <= elapsedMs) {
        nextProgressAtMs += progressIntervalMs;
      }
    }

    const interval = elapsedMs >= slowAfterMs ? slowIntervalMs : intervalMs;
    const remainingMs = timeoutMs - elapsedMs;
    await sleep(Math.min(interval, remainingMs));
  }
}
