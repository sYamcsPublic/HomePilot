// Pure decision helpers for auto-loading the PWA agent session list.
//
// The session list used to stay empty until the reload button was pressed
// because the first fetch ran before the Gateway client existed and was
// then marked as done. These helpers keep the ordering rules testable:
// connect first, fetch after connecting, refetch when the list is shown
// again, and never mark a failed fetch as loaded.

export interface SessionAutoLoadKeys {
  /** Key for the Gateway connection the screen currently wants, if any. */
  connectionKey: string | null;
  /** Key the client was last connected with. */
  connectedKey: string | null;
  /** Key whose session list was last loaded successfully. */
  fetchedKey: string | null;
  /** Key whose session list is currently being loaded. */
  inFlightKey: string | null;
}

/**
 * Identity of a Gateway connection. Kept in memory only; never log or
 * render it because it contains the token.
 */
export function connectionKeyFor(gatewayUrl: string, gatewayToken: string): string | null {
  if (!gatewayUrl || !gatewayToken) return null;
  return `${gatewayUrl}\n${gatewayToken}`;
}

/** True when connection info is present and differs from the connected one. */
export function shouldConnect(keys: Pick<SessionAutoLoadKeys, 'connectionKey' | 'connectedKey'>): boolean {
  return keys.connectionKey !== null && keys.connectionKey !== keys.connectedKey;
}

/**
 * True when a fetch for the current connection should start now because
 * it has not succeeded yet and is not already running. Used right after
 * connecting, so the first fetch cannot race ahead of the client.
 */
export function shouldLoadAfterConnect(keys: SessionAutoLoadKeys): boolean {
  return (
    keys.connectionKey !== null &&
    keys.connectionKey === keys.connectedKey &&
    keys.fetchedKey !== keys.connectionKey &&
    keys.inFlightKey !== keys.connectionKey
  );
}

/**
 * True when showing the session list again should refetch it. Only the
 * hidden -> shown transition counts, so re-renders do not refetch and a
 * failed fetch is retried on the next showing instead of in a loop.
 */
export function shouldRefetchOnShow(input: {
  becameVisible: boolean;
  connectionKey: string | null;
  inFlightKey: string | null;
}): boolean {
  return (
    input.becameVisible &&
    input.connectionKey !== null &&
    input.inFlightKey !== input.connectionKey
  );
}

/**
 * Fetched-key bookkeeping after a load finishes. Success marks the key
 * as loaded; failure clears it so the next showing, reconnect, or manual
 * reload retries. A stale result for an old connection changes nothing.
 */
export function nextFetchedKeyAfterResult(input: {
  key: string;
  success: boolean;
  connectedKey: string | null;
  currentFetchedKey: string | null;
}): string | null {
  if (input.connectedKey !== input.key) return input.currentFetchedKey;
  if (input.success) return input.key;
  return input.currentFetchedKey === input.key ? null : input.currentFetchedKey;
}

export type SessionListDisplay = 'list' | 'loading' | 'error' | 'empty';

/**
 * What the session list area should show. Existing items stay visible
 * during a refetch and after a failed refetch; the empty message only
 * appears after a successful load that really returned zero sessions.
 */
export function sessionListDisplay(input: {
  itemCount: number;
  isLoading: boolean;
  hasLoaded: boolean;
  loadFailed: boolean;
}): SessionListDisplay {
  if (input.itemCount > 0) return 'list';
  if (input.isLoading) return 'loading';
  if (input.loadFailed) return 'error';
  if (!input.hasLoaded) return 'loading';
  return 'empty';
}
