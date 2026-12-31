import { describe, expect, it, vi } from 'vitest';
import { BasePage } from '../page-manager';
import { HomePage } from '../pages/home-page';
import { AgentChatPage } from '../g2-agent/pages/agent-chat-page';

class DummyPage extends BasePage {
  render() {
    return { containerTotalNum: 0 };
  }
}

describe('Long Press exit dialog', () => {
  it('default BasePage long press shows the exit confirmation', async () => {
    const page = new DummyPage();
    const bridge = { shutDownPageContainer: vi.fn(async () => true) };
    (page as unknown as Record<string, any>).bridge = bridge;
    await page.onLongPress();
    expect(bridge.shutDownPageContainer).toHaveBeenCalledTimes(1);
    expect(bridge.shutDownPageContainer).toHaveBeenCalledWith(1);
  });

  it('HomePage inherits the exit confirmation (no no-op override)', async () => {
    const page = new HomePage(async () => {});
    const bridge = { shutDownPageContainer: vi.fn(async () => true) };
    (page as unknown as Record<string, any>).bridge = bridge;
    await page.onLongPress();
    expect(bridge.shutDownPageContainer).toHaveBeenCalledWith(1);
  });

  it('AgentChatPage long press still starts voice input, not exit', async () => {
    const startVoiceInput = vi.fn(async () => {});
    const page = new AgentChatPage(
      {
        getState: () => ({
          voiceState: 'idle',
          questionVoiceConfirm: false,
          pendingQuestions: [],
          pendingPermissions: [],
          selectedSessionID: 'session-1',
          transcript: '',
        }),
        startVoiceInput,
      } as any,
      async () => {},
      async () => {},
      async () => {},
      '/chat',
    );
    const bridge = { shutDownPageContainer: vi.fn(async () => true) };
    (page as unknown as Record<string, any>).bridge = bridge;
    await page.onLongPress();
    expect(startVoiceInput).toHaveBeenCalledTimes(1);
    expect(bridge.shutDownPageContainer).not.toHaveBeenCalled();
  });
});
