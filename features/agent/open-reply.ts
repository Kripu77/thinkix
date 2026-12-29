import type { UIMessage } from 'ai';
import type { Chat } from '@thinkix/storage';

export const RETRY_MS = 2000;

/** Keeps other tabs from reading the same reply. Resolves to what lets go of it, which leaving the page also does. */
export function holdChat(chatId: string, signal: AbortSignal): Promise<() => void> {
  return new Promise((resolve, reject) => {
    navigator.locks
      .request(`thinkix-chat-${chatId}`, { signal }, () => new Promise<void>((release) => resolve(release)))
      .catch(reject);
  });
}

/** The chat as it was when its open reply was asked for. */
export function getReplyStart({ messages, openReply }: Chat): UIMessage[] {
  if (!openReply) return messages;
  return messages
    .slice(0, openReply.messageCount)
    .map((message, index) =>
      index === openReply.messageCount - 1 ? { ...message, parts: message.parts.slice(0, openReply.partCount) } : message,
    );
}

/** Whether anything of a reply has reached these messages. */
export const hasBegun = ({ messageCount, partCount }: NonNullable<Chat['openReply']>, messages: UIMessage[]) =>
  messages.length > messageCount || (messages.at(-1)?.parts.length ?? 0) > partCount;

const getReplyUrl = (replyId: string) => `/api/agent/replies/${replyId}`;

/** Reads a reply again from its start, waiting for the connection. Undefined when the server no longer has it. */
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
