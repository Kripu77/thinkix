'use client';

import { useLiveQuery } from 'dexie-react-hooks';
import { CHAT_SUMMARY_INDEX, db, type ChatDto } from './db';

export type Chat = ChatDto;
export type ChatSummary = Omit<Chat, 'messages'>;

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

/** Resolves to false when the browser could not store the chat. */
export async function saveChat(chat: Pick<Chat, 'id' | 'boardId' | 'messages'>): Promise<boolean> {
  try {
    await db.chats.put({ ...chat, title: createTitle(chat.messages), updatedAt: Date.now() });
    return true;
  } catch (error) {
    console.error('Failed to save chat:', error);
    return false;
  }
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
