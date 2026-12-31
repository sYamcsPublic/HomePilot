import { describe, expect, it, vi } from 'vitest';
import { FileViewerPage } from '../file-viewer-page';

function menuTitles(page: FileViewerPage): string[] {
  return page.render().menuObject?.menuList.map((item) => item.title) ?? [];
}

describe('FileViewerPage bat run menu', () => {
  it('shows 実行 at the end only for gateway bat files', () => {
    const gateway = { runBatFile: vi.fn() } as any;
    const bat = new FileViewerPage(
      { id: 'C:\\hp1\\run-job.bat', name: 'run-job.bat', type: 'file', path: 'C:\\hp1\\run-job.bat' },
      {} as any, async () => true, undefined, undefined, gateway,
    );
    expect(menuTitles(bat)[menuTitles(bat).length - 1]).toBe('実行');

    const text = new FileViewerPage(
      { id: 'C:\\hp1\\note.txt', name: 'note.txt', type: 'file', path: 'C:\\hp1\\note.txt' },
      {} as any, async () => true, undefined, undefined, gateway,
    );
    expect(menuTitles(text)).not.toContain('実行');

    const localBat = new FileViewerPage(
      { id: '/run-job.bat', name: 'run-job.bat', type: 'file', path: '/run-job.bat' },
      {} as any, async () => true,
    );
    expect(menuTitles(localBat)).not.toContain('実行');
  });
});
