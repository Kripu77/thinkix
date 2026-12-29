'use client';

import { useLiveQuery } from 'dexie-react-hooks';
import { CHAT_SUMMARY_INDEX, db, type ChatDto, type OpenReply, type ToolRun } from './db';

export type Chat = ChatDto;
export type ChatSummary = Omit<Chat, 'messages' | 'openReply'>;

const TITLE_LENGTH = 100;

function createTitle(messages: Chat['messages']): string {
  for (const part of messages.flatMap(({ parts }) => parts)) {
    if (part.type === 'text' && part.text.trim()) return part.text.trim().slice(0, TITLE_LENGTH);
  }
  return 'New chat';
}

/** Every saved chat, newest first. Undefined while loading, null when the browser refuses to store anything. */
export function useChats(): ChatSummary[] | null | undefined {
  return useLiveQuery(async () => {
    try {
      // Reading only the index leaves the messages, with their whole drawings, on disk.
      const keys = await db.chats.orderBy(CHAT_SUMMARY_INDEX).reverse().keys();
      return (keys as unknown as [number, string, string, string][]).map(
        ([updatedAt, title, id, boardId]) => ({ updatedAt, title, id, boardId }),
      );
    } catch {
      return null;
    }
  });
}

/** Resolves to undefined when the chat is gone or cannot be read. */
export async function loadChat(id: string): Promise<Chat | undefined> {
  try {
    return await db.chats.get(id);
  } catch (error) {
    console.error('Failed to load chat:', error);
  }
}

type ChatContent = Pick<Chat, 'id' | 'boardId' | 'messages'>;

/** Runs only while the chat still waits for this reply, so a tab that lost it changes nothing. */
function updateChat<Result>(
  chatId: string,
  replyId: string | undefined,
  update: (chat: Chat | undefined) => Promise<Result>,
): Promise<Result | undefined> {
  return db.transaction('rw', db.chats, async () => {
    const chat = await db.chats.get(chatId);
    return chat?.openReply?.id === replyId ? update(chat) : undefined;
  });
}

const putChat = (chat: ChatContent, openReply?: OpenReply) =>
  db.chats.put({ ...chat, openReply, title: createTitle(chat.messages), updatedAt: Date.now() });

/** Resolves to false when the browser could not store the chat. */
export async function saveChat(chat: ChatContent, replyId?: string): Promise<boolean> {
  try {
    await updateChat(chat.id, replyId, (saved) => putChat(chat, saved?.openReply));
    return true;
  } catch (error) {
    console.error('Failed to save chat:', error);
    return false;
  }
}

/** Stores what is about to be sent. Resolves to false when the chat has moved on from `previousId`. */
export async function openReply(chat: ChatContent, replyId: string, previousId?: string): Promise<boolean> {
  const { messages } = chat;
  const last = messages.at(-1);
  const partCount = last?.parts.length ?? 0;
  const reply = { id: replyId, messageCount: messages.length, partCount, toolRuns: {} };
  return Boolean(await updateChat(chat.id, previousId, () => putChat(chat, reply)));
}

const putToolRun = (chat: Chat, reply: OpenReply, toolCallId: string, run: ToolRun | null) =>
  db.chats.put({ ...chat, openReply: { ...reply, toolRuns: { ...reply.toolRuns, [toolCallId]: run } } });

/** Only 'new' may act. 'started' means a page that is gone acted, or was about to, and never said how it went. */
export async function claimToolRun(
  chatId: string,
  replyId: string,
  toolCallId: string,
): Promise<ToolRun | 'new' | 'started' | 'lost'> {
  const claim = await updateChat(chatId, replyId, async (chat) => {
    const reply = chat!.openReply!;
    if (toolCallId in reply.toolRuns) return reply.toolRuns[toolCallId] ?? 'started';
    await putToolRun(chat!, reply, toolCallId, null);
    return 'new';
  });
  return claim ?? 'lost';
}

/** Resolves to false when the reply was stopped meanwhile. */
export async function finishToolRun(chatId: string, replyId: string, toolCallId: string, run: ToolRun, boardId: string) {
  const saved = await updateChat(chatId, replyId, (chat) =>
    putToolRun({ ...chat!, boardId }, chat!.openReply!, toolCallId, run),
  );
  return Boolean(saved);
}

/** Stores the finished answer and stops waiting for it, in one write. */
export async function endReply(chat: ChatContent, replyId: string): Promise<void> {
  await updateChat(chat.id, replyId, () => putChat(chat));
}

/** Stops waiting for whatever reply is open, whichever tab reads it. Resolves to its id. */
export function dropReply(chatId: string): Promise<string | undefined> {
  return db.transaction('rw', db.chats, async () => {
    const openId = (await db.chats.get(chatId))?.openReply?.id;
    if (openId) await db.chats.update(chatId, { openReply: undefined });
    return openId;
  });
}

/** Resolves to the deleted chat, which `restoreChat` can put back. */
export async function deleteChat(id: string): Promise<Chat | undefined> {
  const chat = await db.chats.get(id);
  await db.chats.delete(id);
  return chat;
}

/** Puts back a chat returned by `deleteChat`, at its old place in the list. */
export async function restoreChat(chat: Chat): Promise<void> {
  await db.chats.put(chat);
}
