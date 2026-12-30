/**
 * Small helpers for applying the PWA startup screen exactly once per
 * page load.
 *
 * The startup decision may wait on a Gateway connection check. If the
 * user picks a file system (or changes the connection settings) while
 * that check is still running, the late startup decision must not
 * overwrite the user's choice: the user action invalidates the
 * current generation, and the startup flow checks `isCurrent` before
 * committing any navigation.
 */
export class StartupGeneration {
  private generation = 0;

  /** Start a startup decision and return its generation number. */
  begin(): number {
    this.generation += 1;
    return this.generation;
  }

  /** Invalidate any in-flight startup decision (user took over). */
  invalidate(): void {
    this.generation += 1;
  }

  isCurrent(generation: number): boolean {
    return generation === this.generation;
  }
}

/**
 * Upper bound for the Gateway check during PWA startup. The Gateway
 * service itself has no request timeout, so without this a Gateway
 * that never answers would leave the PWA sitting on Home with the
 * startup decision pending forever. Manual connection attempts keep
 * their existing (unbounded) behaviour.
 */
export const PWA_STARTUP_GATEWAY_TIMEOUT_MS = 8000;

export class StartupTimeoutError extends Error {
  constructor(message = 'Gateway startup check timed out') {
    super(message);
    this.name = 'StartupTimeoutError';
  }
}

/**
 * Race a promise against a timeout. A late rejection of the original
 * promise is swallowed so it cannot surface as an unhandled
 * rejection after the timeout already decided the outcome.
 */
export function withStartupTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number = PWA_STARTUP_GATEWAY_TIMEOUT_MS,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new StartupTimeoutError()), timeoutMs);
  });
  promise.catch(() => undefined);
  return Promise.race([promise, timeout]).finally(() => {
    if (timer !== undefined) clearTimeout(timer);
  });
}
