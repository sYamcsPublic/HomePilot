/**
 * LastViewedFileStore keeps a single cross-source pointer to the file the
 * user viewed most recently, whether it lives in the app (Local) or on the
 * home PC (Gateway).
 *
 * The pointer is recorded when a file is opened, so at G2 startup the
 * runtime can tell which side was viewed last even when the Gateway is
 * unreachable and its history cannot be read. It complements — never
 * replaces — the existing Local / Gateway histories, whose storage
 * formats are unchanged.
 */

export type LastViewedSource = 'local' | 'gateway';

export interface LastViewedFile {
  source: LastViewedSource;
  path: string;
  lastViewedAt: number;
}

const STORAGE_KEY = 'homepilot.lastViewedFile';

function isLastViewedFile(value: unknown): value is LastViewedFile {
  if (typeof value !== 'object' || value === null) return false;
  const entry = value as Record<string, unknown>;
  return (
    (entry.source === 'local' || entry.source === 'gateway') &&
    typeof entry.path === 'string' &&
    entry.path.length > 0 &&
    typeof entry.lastViewedAt === 'number' &&
    Number.isFinite(entry.lastViewedAt) &&
    entry.lastViewedAt >= 0
  );
}

export function loadLastViewedFile(): LastViewedFile | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isLastViewedFile(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function recordLastViewedFile(entry: LastViewedFile): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entry));
  } catch {
    // localStorage unavailable — silently ignore
  }
}

/**
 * Drop the pointer only when it points at the given file, e.g. when the
 * user manually removes that file from the viewing history. A pointer to
 * any other file (including the same path on the other source) is kept.
 */
export function clearLastViewedFileIfMatches(
  source: LastViewedSource,
  path: string,
): void {
  const current = loadLastViewedFile();
  if (!current || current.source !== source || current.path !== path) return;
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // localStorage unavailable — silently ignore
  }
}
