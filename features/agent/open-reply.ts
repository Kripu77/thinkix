import type { UIMessage } from 'ai';
import type { Chat } from '@thinkix/storage';

export const RETRY_MS = 2000;

export function holdChat(chatId: string, signal: AbortSignal): Promise<() => void> {
  return new Promise((resolve, reject) => {
    navigator.locks
      .request(`thinkix-chat-${chatId}`, { signal }, () => new Promise<void>((release) => resolve(release)))
      .catch(reject);
  });
}

export function getReplyStart({ messages, openReply }: Chat): UIMessage[] {
  if (!openReply) return messages;
  return messages
    .slice(0, openReply.messageCount)
    .map((message, index) =>
      index === openReply.messageCount - 1 ? { ...message, parts: message.parts.slice(0, openReply.partCount) } : message,
    );
}

export const hasBegun = ({ messageCount, partCount }: NonNullable<Chat['openReply']>, messages: UIMessage[]) =>
  messages.length > messageCount || (messages.at(-1)?.parts.length ?? 0) > partCount;

const getReplyUrl = (replyId: string) => `/api/agent/replies/${replyId}`;

export async function readReplyAgain(replyId: string, signal: AbortSignal): Promise<Response | undefined> {
  while (true) {
    try {
      const response = await fetch(getReplyUrl(replyId), { signal });
      return response.status === 200 ? response : undefined;
    } catch (error) {
      if (signal.aborted) throw error;
      await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
    }
  }
}

export function stopReplyOnServer(replyId: string): Promise<unknown> {
  return fetch(getReplyUrl(replyId), { method: 'DELETE', keepalive: true });
}
