'use client';

import { useLiveQuery } from 'dexie-react-hooks';
import { CHAT_SUMMARY_INDEX, db, type ChatDto, type OpenReply, type ToolRun } from './db';
import { makeRoomFor } from './make-room';

export type Chat = ChatDto;
export type ChatSummary = Omit<Chat, 'messages' | 'openReply'>;

const TITLE_LENGTH = 100;

function createTitle(messages: Chat['messages']): string {
  const [{ parts }] = messages;
  const text = parts.find((part) => part.type === 'text')?.text.trim();
  const fileName = parts.find((part) => part.type === 'file')?.filename;
  return (text || fileName || 'New chat').slice(0, TITLE_LENGTH);
}

export function useChats(): ChatSummary[] | null | undefined {
  return useLiveQuery(async () => {
    try {
      const keys = await db.chats.orderBy(CHAT_SUMMARY_INDEX).reverse().keys();
      return (keys as unknown as [number, string, string, string][]).map(
        ([updatedAt, title, id, boardId]) => ({ updatedAt, title, id, boardId }),
      );
    } catch {
      return null;
    }
  });
}

export const hasChats = async () => (await db.chats.count()) > 0;

export async function loadChat(id: string): Promise<Chat | undefined> {
  try {
    return await db.chats.get(id);
  } catch (error) {
    console.error('Failed to load chat:', error);
  }
}

type ChatContent = Pick<Chat, 'id' | 'boardId' | 'messages'>;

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

const putChat = async (chat: ChatContent, openReply?: OpenReply) => {
  if (chat.messages.length === 0) return db.chats.delete(chat.id);
  return makeRoomFor(() => db.chats.put({ ...chat, openReply, title: createTitle(chat.messages), updatedAt: Date.now() }));
};

export async function saveChat(chat: ChatContent, replyId?: string): Promise<boolean> {
  try {
    await updateChat(chat.id, replyId, (saved) => putChat(chat, saved?.openReply));
    return true;
  } catch (error) {
    console.error('Failed to save chat:', error);
    return false;
  }
}

export async function openReply(chat: ChatContent, replyId: string, previousId?: string): Promise<boolean> {
  const { messages } = chat;
  const last = messages.at(-1);
  const partCount = last?.parts.length ?? 0;
  const reply = { id: replyId, messageCount: messages.length, partCount, toolRuns: {} };
  return Boolean(await updateChat(chat.id, previousId, () => putChat(chat, reply)));
}

const putToolRun = (chat: Chat, reply: OpenReply, toolCallId: string, run: ToolRun | null) =>
  db.chats.put({ ...chat, openReply: { ...reply, toolRuns: { ...reply.toolRuns, [toolCallId]: run } } });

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

export async function finishToolRun(chatId: string, replyId: string, toolCallId: string, run: ToolRun, boardId: string) {
  const saved = await updateChat(chatId, replyId, (chat) =>
    putToolRun({ ...chat!, boardId }, chat!.openReply!, toolCallId, run),
  );
  return Boolean(saved);
}

export async function endReply(chat: ChatContent, replyId: string): Promise<void> {
  await updateChat(chat.id, replyId, () => putChat(chat));
}

export function dropReply(chatId: string): Promise<string | undefined> {
  return db.transaction('rw', db.chats, async () => {
    const openId = (await db.chats.get(chatId))?.openReply?.id;
    if (openId) await db.chats.update(chatId, { openReply: undefined });
    return openId;
  });
}

export async function deleteChat(id: string): Promise<Chat | undefined> {
  const chat = await db.chats.get(id);
  await db.chats.delete(id);
  return chat;
}

export async function restoreChat(chat: Chat): Promise<void> {
  await db.chats.put(chat);
}
