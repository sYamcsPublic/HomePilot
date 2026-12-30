import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { resolveG2InitialPage, G2RuntimeManager } from '../g2-runtime';
import type { BasePage } from '../page-manager';
import {
  type G2StartupScreen,
  loadG2StartupScreen,
  saveG2StartupScreen,
} from '../../services/G2StartupScreenSettings';

const ALL_SCREENS: G2StartupScreen[] = ['explorer', 'history', 'agent', 'home', 'lastFile'];

const CONNECTED = { hasGateway: true, hasAgent: true } as const;
const DISCONNECTED = { hasGateway: false, hasAgent: false } as const;

function createLocalStorageStub() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
  };
}

beforeEach(() => {
  (globalThis as { localStorage?: unknown }).localStorage = createLocalStorageStub();
});

afterEach(() => {
  (globalThis as { localStorage?: unknown }).localStorage = undefined;
});

describe('G2起動画面の決定 (Gateway接続あり)', () => {
  it.each(ALL_SCREENS)('startupScreen=%s → %s', (screen) => {
    expect(resolveG2InitialPage(screen, CONNECTED)).toBe(screen);
  });

  it('Agent が無い場合は agent 設定でも従来どおり explorer にフォールバックする', () => {
    expect(resolveG2InitialPage('agent', { hasGateway: true, hasAgent: false })).toBe('explorer');
  });
});

describe('G2起動画面の決定 (Gateway接続なし)', () => {
  it.each(ALL_SCREENS.filter((s) => s !== 'lastFile'))(
    'startupScreen=%s → home',
    (screen) => {
      expect(resolveG2InitialPage(screen, DISCONNECTED)).toBe('home');
    },
  );

  it('lastFile だけは候補判定へ進める（Local側が最後なら未接続でも開く）', () => {
    expect(resolveG2InitialPage('lastFile', DISCONNECTED)).toBe('lastFile');
  });

  it('設定値 homepilot.g2StartupScreen を書き換えない', () => {
    saveG2StartupScreen('explorer');
    expect(resolveG2InitialPage('explorer', DISCONNECTED)).toBe('home');
    expect(loadG2StartupScreen()).toBe('explorer');
    expect(localStorage.getItem('homepilot.g2StartupScreen')).toBe('"explorer"');
  });
});

describe('G2起動画面の決定 (設定読み込み)', () => {
  it('保存済み設定がある場合はそれを採用する（Gateway接続時）', () => {
    saveG2StartupScreen('history');
    expect(resolveG2InitialPage(loadG2StartupScreen(), CONNECTED)).toBe('history');

    saveG2StartupScreen('agent');
    expect(resolveG2InitialPage(loadG2StartupScreen(), CONNECTED)).toBe('agent');

    saveG2StartupScreen('home');
    expect(resolveG2InitialPage(loadG2StartupScreen(), CONNECTED)).toBe('home');

    saveG2StartupScreen('lastFile');
    expect(resolveG2InitialPage(loadG2StartupScreen(), CONNECTED)).toBe('lastFile');
  });

  it('保存済み設定がある場合も Gateway 接続なしなら home へフォールバックする', () => {
    saveG2StartupScreen('history');
    expect(resolveG2InitialPage(loadG2StartupScreen(), DISCONNECTED)).toBe('home');

    // lastFile は Gateway 未接続でも候補判定へ進む（設定値は書き換えない）
    saveG2StartupScreen('lastFile');
    expect(resolveG2InitialPage(loadG2StartupScreen(), DISCONNECTED)).toBe('lastFile');
    expect(loadG2StartupScreen()).toBe('lastFile');
  });

  it('未設定ならデフォルト explorer（Gateway接続時）', () => {
    expect(loadG2StartupScreen()).toBe('explorer');
    expect(resolveG2InitialPage(loadG2StartupScreen(), CONNECTED)).toBe('explorer');
  });
});

describe('G2起動 lastFile の遷移 (G2RuntimeManager)', () => {
  function makeRuntime(history: { path: string; lastViewedAt: number }[], exists: boolean) {
    const mgr = new G2RuntimeManager();
    const navigated: BasePage[] = [];
    let currentPage: BasePage | null = null;
    const deleted: string[] = [];

    (mgr as any).pageManager = {
      getCurrentPage: () => currentPage,
      navigateTo: async (page: BasePage) => {
        navigated.push(page);
        currentPage = page;
        return true;
      },
    };
    (mgr as any).gatewayService = {
      isAvailable: true,
      getRootPath: () => '/root',
      getViewerState: async () => ({ history }),
      fileExists: async () => exists,
      deleteHistory: async (path: string) => {
        deleted.push(path);
      },
    };
    return { mgr, navigated, deleted, internal: mgr as unknown as Record<string, any> };
  }

  it('履歴先頭のファイルをビューアで開き、ダブルタップで履歴→Homeへ戻る', async () => {
    const { mgr, navigated, internal } = makeRuntime(
      [{ path: '/root/novel.txt', lastViewedAt: 2 }, { path: '/root/old.txt', lastViewedAt: 1 }],
      true,
    );
    await internal.navigateToLastFileOrHistory();
    const viewer = navigated[navigated.length - 1] as any;
    expect(viewer.pageType).toBe('FileViewerPage');
    expect(viewer.getCurrentPath()).toBe('/root/novel.txt');

    // ビューアでダブルタップ → 履歴（戻り先なし）
    await viewer.onDoubleClick();
    const historyPage = navigated[navigated.length - 1] as any;
    expect(historyPage.pageType).toBe('HistoryPage');
    expect(internal.historyReturnPage).toBeNull();

    // 履歴でダブルタップ → Home（ビューアへ循環しない）
    await historyPage.onDoubleClick();
    expect(navigated[navigated.length - 1].pageType).toBe('HomePage');
    expect(mgr).toBeTruthy();
  });

  it('履歴が空なら履歴画面へフォールバックする', async () => {
    const { navigated, internal } = makeRuntime([], true);
    await internal.navigateToLastFileOrHistory();
    expect(navigated[navigated.length - 1].pageType).toBe('HistoryPage');
    expect(internal.historyReturnPage).toBeNull();
  });

  it('最後のファイルが消えていれば履歴画面へフォールバックし、履歴は削除しない', async () => {
    const { navigated, deleted, internal } = makeRuntime(
      [{ path: '/root/gone.txt', lastViewedAt: 1 }],
      false,
    );
    await internal.navigateToLastFileOrHistory();
    expect(navigated[navigated.length - 1].pageType).toBe('HistoryPage');
    expect(deleted).toEqual([]);
  });

  function setLocalHistory(entries: { path: string; lastViewedAt: number }[]) {
    localStorage.setItem('homepilot.localFileHistory', JSON.stringify(entries));
  }

  function setPointer(pointer: {
    source: 'local' | 'gateway';
    path: string;
    lastViewedAt: number;
  }) {
    localStorage.setItem('homepilot.lastViewedFile', JSON.stringify(pointer));
  }

  function attachLocalService(internal: Record<string, any>, exists = true) {
    internal.localFileService = {
      getRootPath: () => '/',
      getItem: async (path: string) => (exists ? { path } : null),
    };
  }

  it('最後がLocalならGateway未接続でも開き、ダブルタップでLocal履歴→Homeへ戻る', async () => {
    const { navigated, internal } = makeRuntime([], true);
    internal.gatewayService = null;
    attachLocalService(internal);
    setLocalHistory([{ path: '/memo.txt', lastViewedAt: 2000 }]);
    setPointer({ source: 'local', path: '/memo.txt', lastViewedAt: 2000 });

    await internal.navigateToLastFileOrHistory();
    const viewer = navigated[navigated.length - 1] as any;
    expect(viewer.pageType).toBe('FileViewerPage');
    expect(viewer.getCurrentPath()).toBe('/memo.txt');
    expect(internal.connectionMode).toBe('local');
    // Local側ではGatewayサービスを渡さない（Local既読位置・Agent入口なし）
    expect(viewer.gatewayService).toBeNull();

    await viewer.onDoubleClick();
    const historyPage = navigated[navigated.length - 1] as any;
    expect(historyPage.pageType).toBe('HistoryPage');
    expect(internal.connectionMode).toBe('local');
    expect(internal.historyReturnPage).toBeNull();

    await historyPage.onDoubleClick();
    expect(navigated[navigated.length - 1].pageType).toBe('HomePage');
  });

  it('最後がGatewayで未接続なら古いLocalを開かずHomeへ戻る', async () => {
    const { navigated, internal } = makeRuntime([], true);
    internal.gatewayService = null;
    attachLocalService(internal);
    setLocalHistory([{ path: '/old-local.txt', lastViewedAt: 1000 }]);
    setPointer({ source: 'gateway', path: '/root/novel.txt', lastViewedAt: 2000 });

    await internal.navigateToLastFileOrHistory();
    expect(navigated[navigated.length - 1].pageType).toBe('HomePage');
  });

  it('ポインタ導入前でもGateway未接続でLocal履歴だけあればLocal先頭を開く', async () => {
    const { navigated, internal } = makeRuntime([], true);
    internal.gatewayService = null;
    attachLocalService(internal);
    setLocalHistory([{ path: '/memo.txt', lastViewedAt: 1000 }]);

    await internal.navigateToLastFileOrHistory();
    const viewer = navigated[navigated.length - 1] as any;
    expect(viewer.pageType).toBe('FileViewerPage');
    expect(viewer.getCurrentPath()).toBe('/memo.txt');
    expect(internal.connectionMode).toBe('local');
  });

  it('Gateway接続時は履歴先頭の時刻比較で新しい側を開く', async () => {
    const { navigated, internal } = makeRuntime(
      [{ path: '/root/novel.txt', lastViewedAt: 1000 }],
      true,
    );
    attachLocalService(internal);
    setLocalHistory([{ path: '/memo.txt', lastViewedAt: 2000 }]);

    await internal.navigateToLastFileOrHistory();
    const viewer = navigated[navigated.length - 1] as any;
    expect(viewer.pageType).toBe('FileViewerPage');
    expect(viewer.getCurrentPath()).toBe('/memo.txt');
    expect(internal.connectionMode).toBe('local');
  });

  it('同点ならポインタを優先する', async () => {
    const { navigated, internal } = makeRuntime(
      [{ path: '/root/novel.txt', lastViewedAt: 2000 }],
      true,
    );
    attachLocalService(internal);
    setLocalHistory([{ path: '/memo.txt', lastViewedAt: 2000 }]);
    setPointer({ source: 'gateway', path: '/root/novel.txt', lastViewedAt: 2000 });

    await internal.navigateToLastFileOrHistory();
    const viewer = navigated[navigated.length - 1] as any;
    expect(viewer.getCurrentPath()).toBe('/root/novel.txt');
    expect(internal.connectionMode).toBe('gateway');
  });

  it('Localファイルが消えていればLocal履歴へ戻り、履歴とポインタは消さない', async () => {
    const { navigated, internal } = makeRuntime([], true);
    internal.gatewayService = null;
    attachLocalService(internal, false);
    setLocalHistory([{ path: '/gone.txt', lastViewedAt: 2000 }]);
    setPointer({ source: 'local', path: '/gone.txt', lastViewedAt: 2000 });

    await internal.navigateToLastFileOrHistory();
    expect(navigated[navigated.length - 1].pageType).toBe('HistoryPage');
    expect(internal.connectionMode).toBe('local');
    expect(localStorage.getItem('homepilot.localFileHistory')).toContain('/gone.txt');
    expect(localStorage.getItem('homepilot.lastViewedFile')).toContain('/gone.txt');
  });

  it('候補が無くGateway未接続ならLocal履歴画面へ出す', async () => {
    const { navigated, internal } = makeRuntime([], true);
    internal.gatewayService = null;
    attachLocalService(internal);

    await internal.navigateToLastFileOrHistory();
    expect(navigated[navigated.length - 1].pageType).toBe('HistoryPage');
    expect(internal.connectionMode).toBe('local');
    expect(internal.historyReturnPage).toBeNull();
  });
});
