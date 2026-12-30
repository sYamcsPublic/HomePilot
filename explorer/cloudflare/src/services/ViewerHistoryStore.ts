import { FileViewHistoryEntry } from '../domain/types';
import { GatewayFileSystemService } from './GatewayFileSystemService';
import { HistoryAccess } from './HistoryAccess';
import {
  clearLastViewedFileIfMatches,
  recordLastViewedFile,
} from './LastViewedFileStore';

/**
 * ViewerHistoryStore manages file viewing history via Gateway API.
 * No localStorage fallback — Gateway is the Single Source of Truth.
 */

export async function getHistory(
  gatewayService: GatewayFileSystemService,
): Promise<FileViewHistoryEntry[]> {
  try {
    const state = await gatewayService.getViewerState();
    return state.history || [];
  } catch {
    return [];
  }
}

export async function addToHistory(
  gatewayService: GatewayFileSystemService,
  filePath: string,
  viewedAt: number = Date.now(),
): Promise<void> {
  try {
    await gatewayService.patchHistory(filePath, viewedAt);
  } catch {
    // Gateway unavailable — silently ignore
  }
}

export async function removeFromHistory(
  gatewayService: GatewayFileSystemService,
  filePath: string,
): Promise<void> {
  try {
    await gatewayService.deleteHistory(filePath);
  } catch {
    // Gateway unavailable — silently ignore
  }
}

export async function checkHistoryFilesExist(
  gatewayService: GatewayFileSystemService,
  history: FileViewHistoryEntry[],
): Promise<Map<string, boolean>> {
  const results = new Map<string, boolean>();
  const checks = history.map(async (entry) => {
    const exists = await gatewayService.fileExists(entry.path);
    results.set(entry.path, exists);
  });
  await Promise.allSettled(checks);
  return results;
}

export function createGatewayHistoryAccess(
  gatewayService: GatewayFileSystemService,
): HistoryAccess {
  return {
    addToHistory: async (path) => {
      const now = Date.now();
      // Record the pointer even if the Gateway history write fails:
      // the file was viewed, and startup must know it was the Gateway
      // side that was viewed last.
      recordLastViewedFile({ source: 'gateway', path, lastViewedAt: now });
      await addToHistory(gatewayService, path, now);
    },
    getHistory: () => getHistory(gatewayService),
    removeFromHistory: async (path) => {
      await removeFromHistory(gatewayService, path);
      clearLastViewedFileIfMatches('gateway', path);
    },
    checkFilesExist: (history) => checkHistoryFilesExist(gatewayService, history),
  };
}
