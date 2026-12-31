import { describe, expect, it, vi } from 'vitest';
import { AgentChatPage } from '../agent-chat-page';

describe('AgentChatPage scroll mode default', () => {
  it('defaults to keyboard mode (header k) like FileViewerPage', async () => {
    const page = new AgentChatPage(
      { getState: () => ({ voiceState: 'idle', questionVoiceConfirm: false, pendingQuestions: [], pendingPermissions: [], selectedSessionID: null, transcript: '' }) } as any,
      async () => {},
      async () => {},
      async () => {},
      '/chat',
    );
    const internal = page as unknown as Record<string, any>;
    internal.wrappedLines = Array.from({ length: 30 }, (_, i) => `line ${i}`);
    internal.scrollLine = 8;
    internal.renderPage = vi.fn().mockResolvedValue(undefined);

    const header = page.render().textObject?.[0]?.content ?? '';
    expect(header).toContain(']k');

    await page.onScrollUp();
    expect(internal.scrollLine).toBe(0);
    await page.onScrollDown();
    expect(internal.scrollLine).toBe(8);
  });
});
