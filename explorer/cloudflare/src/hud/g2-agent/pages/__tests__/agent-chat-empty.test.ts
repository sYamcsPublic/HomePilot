import { describe, expect, it } from 'vitest';
import { AGENT_CHAT_EMPTY_TEXT, AgentChatPage } from '../agent-chat-page';

function makePage(messages: unknown[]) {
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
    } as any,
    async () => {},
    async () => {},
    async () => {},
    '/chat',
  );
  const internal = page as unknown as Record<string, any>;
  internal.messages = messages;
  internal.buildChatText();
  internal.buildWrappedLines();
  return { page, internal };
}

describe('AgentChatPage empty chat', () => {
  it('shows the PWA empty wording when there are no messages', () => {
    const { page, internal } = makePage([]);
    expect(internal.wrappedLines).toEqual([]);
    const body = page.render().textObject?.[1]?.content ?? '';
    expect(body).toBe(AGENT_CHAT_EMPTY_TEXT);
    expect(body).toBe('Start a conversation with OpenCode.');
  });

  it('does not show the empty wording once a message exists', () => {
    const { page } = makePage([
      {
        id: 'm1',
        sessionID: 'session-1',
        role: 'user',
        contentText: 'hello',
        parts: [],
        time: { created: 1767225600000 },
      },
    ]);
    const body = page.render().textObject?.[1]?.content ?? '';
    expect(body).toContain('hello');
    expect(body).not.toContain(AGENT_CHAT_EMPTY_TEXT);
  });

  it('treats blank-only wrapped lines as empty', () => {
    const { page, internal } = makePage([]);
    internal.wrappedLines = [''];
    const body = page.render().textObject?.[1]?.content ?? '';
    expect(body).toBe(AGENT_CHAT_EMPTY_TEXT);
  });
});
