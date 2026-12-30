import { describe, it, expect, vi, beforeEach } from 'vitest';
import { FileViewerPage, G2_VIEWER_LINES } from '../file-viewer-page';
import { WIDGET_KEYS } from '../../widget-text';
import type { FileSystemItem } from '../../../domain/types';

const FILE_PATH = '/notes/readme.txt';

function makeFile(): FileSystemItem {
  return { id: FILE_PATH, name: 'readme.txt', type: 'file', path: FILE_PATH };
}

function makeWrappedLines(count = 100) {
  return Array.from({ length: count }, (_, i) => ({
    text: `line ${i}`,
    logicalLineIndex: i,
    isFirstOfLogical: true,
  }));
}

describe('FileViewerPage dashboard widget save', () => {
  let page: FileViewerPage;
  let internal: Record<string, any>;
  let setLocalStorage: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    setLocalStorage = vi.fn().mockResolvedValue(true);
    page = new FileViewerPage(makeFile(), {} as any, async () => true);
    internal = page as unknown as Record<string, any>;
    internal.wrappedLines = makeWrappedLines();
    internal.scrollPosition = 0;
    internal.loadSucceeded = true;
    internal.bridge = { setLocalStorage, getLocalStorage: vi.fn() };
    internal.renderPage = vi.fn().mockResolvedValue(undefined);
    internal.notifyStatus = vi.fn();
  });

  it('saves the visible 9 lines on manual scroll', async () => {
    await page.onScrollDown();
    expect(internal.scrollPosition).toBe(8);
    await vi.waitFor(() => expect(setLocalStorage).toHaveBeenCalledTimes(4));
    expect(setLocalStorage).toHaveBeenCalledWith(
      WIDGET_KEYS.expanded1,
      'line 8\nline 9\nline 10',
    );
  });

  it('does not save again when the body is unchanged (top while already at top)', async () => {
    internal.saveWidgetTextIfChanged();
    await vi.waitFor(() => expect(setLocalStorage).toHaveBeenCalledTimes(4));
    await page.onMenuItemClick('top');
    expect(setLocalStorage).toHaveBeenCalledTimes(4);
  });

  it('saves on bottom jump', async () => {
    await page.onMenuItemClick('bottom');
    const max = 100 - G2_VIEWER_LINES;
    expect(internal.scrollPosition).toBe(max);
    await vi.waitFor(() => expect(setLocalStorage).toHaveBeenCalledTimes(4));
    expect(setLocalStorage).toHaveBeenCalledWith(
      WIDGET_KEYS.expanded3,
      `line ${max + 6}\nline ${max + 7}\nline ${max + 8}`,
    );
  });

  it('auto-scroll tick saves only when it actually advances', async () => {
    internal.autoScrollEnabled = true;
    internal.isActive = true;
    internal.autoScrollLastTickTime = Date.now();
    internal.autoScrollRemainingMs = 30000;
    page.onAutoTick();
    expect(setLocalStorage).not.toHaveBeenCalled();

    internal.autoScrollRemainingMs = 0;
    internal.autoScrollLastTickTime = Date.now() - 1000;
    page.onAutoTick();
    expect(internal.scrollPosition).toBe(8);
    await vi.waitFor(() => expect(setLocalStorage).toHaveBeenCalledTimes(4));
  });

  it('does not overwrite the widget with an error body', async () => {
    internal.loadSucceeded = false;
    internal.wrappedLines = [
      { text: 'Error reading file: boom', logicalLineIndex: 0, isFirstOfLogical: true },
    ];
    internal.scrollPosition = 0;
    internal.saveWidgetTextIfChanged();
    await page.onMenuItemClick('top');
    expect(setLocalStorage).not.toHaveBeenCalled();
  });
});
