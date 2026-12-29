import type { PlaitTheme, Viewport } from '@plait/core';
import type { UIMessage } from 'ai';
import Dexie, { Table } from 'dexie';

export interface BoardDto {
  id: string;
  name: string;
  elements: unknown[];
  viewport: Viewport;
  theme?: PlaitTheme;
  createdAt: number;
  updatedAt: number;
}

export interface MetadataDto {
  key: string;
  value: string;
  /** On a room link, until the host's board has reached the room. */
  isUnfilled?: true;
  /** On a room link, once the board was edited alone. It only says whose copy of the room this is. */
  isDetached?: true;
}

export interface ChatDto {
  id: string;
  title: string;
  boardId: string;
  messages: UIMessage[];
  updatedAt: number;
}

export const CHAT_SUMMARY_INDEX = '[updatedAt+title+id+boardId]';

export class ThinkixDB extends Dexie {
  boards!: Table<BoardDto, string>;
  metadata!: Table<MetadataDto, string>;
  chats!: Table<ChatDto, string>;

  constructor() {
    super('thinkix-storage-v2');
    this.version(1).stores({
      boards: 'id, name, updatedAt',
      metadata: 'key',
    });
    this.version(2).stores({ chats: `id, ${CHAT_SUMMARY_INDEX}` });
  }
}

export const db = new ThinkixDB();
