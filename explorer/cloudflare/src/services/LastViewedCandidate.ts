import type { FileViewHistoryEntry } from '../domain/types';
import type { LastViewedFile, LastViewedSource } from './LastViewedFileStore';

/**
 * Shared "last viewed file" startup decision for the glasses and the
 * PWA, so both surfaces pick the same file and fall back the same way.
 *
 * The candidate is the newest of:
 * - the cross-source pointer (LastViewedFileStore), recorded when a
 *   file is opened — this is what lets startup know the Gateway side
 *   was viewed last even while the Gateway is unreachable;
 * - the head of the Local (app) history;
 * - the head of the Gateway (home PC) history, when it could be read
 *   (this also picks up files viewed on another device).
 * Ties go to the pointer, then to the Local head. Before the pointer
 * existed, a disconnected startup with only a Local history therefore
 * opens that Local head (migration).
 */
export function selectLastViewedCandidate(input: {
  pointer: LastViewedFile | null;
  localHead: FileViewHistoryEntry | null | undefined;
  gatewayHead: FileViewHistoryEntry | null | undefined;
}): LastViewedFile | null {
  const candidates: LastViewedFile[] = [];
  if (input.pointer) candidates.push(input.pointer);
  if (input.localHead) {
    candidates.push({
      source: 'local',
      path: input.localHead.path,
      lastViewedAt: input.localHead.lastViewedAt,
    });
  }
  if (input.gatewayHead) {
    candidates.push({
      source: 'gateway',
      path: input.gatewayHead.path,
      lastViewedAt: input.gatewayHead.lastViewedAt,
    });
  }

  // Newest wins; on a tie the earlier candidate (the pointer) stays.
  let candidate: LastViewedFile | null = null;
  for (const entry of candidates) {
    if (!candidate || entry.lastViewedAt > candidate.lastViewedAt) {
      candidate = entry;
    }
  }
  return candidate;
}

export type LastFileStartupAction =
  | { kind: 'open'; source: LastViewedSource; path: string; lastViewedAt: number }
  | { kind: 'history'; source: LastViewedSource }
  | { kind: 'home' };

/**
 * Fallbacks (the startup setting itself is never rewritten):
 * - Last viewed was Gateway but it is unreachable -> Home. An older
 *   Local file must not be opened as if it were the last viewed.
 * - No candidate at all -> History of the reachable side (Gateway
 *   when connected, Local otherwise).
 * A candidate whose file no longer exists is handled by the caller,
 * which shows the same side's History without deleting the history
 * entry or the pointer.
 */
export function resolveLastFileStartupAction(input: {
  candidate: LastViewedFile | null;
  hasGateway: boolean;
}): LastFileStartupAction {
  const { candidate, hasGateway } = input;
  if (!candidate) {
    return { kind: 'history', source: hasGateway ? 'gateway' : 'local' };
  }
  if (candidate.source === 'gateway' && !hasGateway) {
    return { kind: 'home' };
  }
  return {
    kind: 'open',
    source: candidate.source,
    path: candidate.path,
    lastViewedAt: candidate.lastViewedAt,
  };
}
