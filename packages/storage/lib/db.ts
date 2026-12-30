import type { PlaitTheme, Viewport } from '@plait/core';
import type { CommentPlace } from '@thinkix/shared';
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
  isUnfilled?: true;
  isDetached?: true;
}

export type ToolRun = { output: unknown } | { errorText: string };

export interface OpenReply {
  id: string;
  messageCount: number;
  partCount: number;
  toolRuns: Record<string, ToolRun | null>;
}

export interface ChatDto {
  id: string;
  title: string;
  boardId: string;
  messages: UIMessage[];
  updatedAt: number;
  openReply?: OpenReply;
}

export interface WaitingCommentDto {
  id: string;
  boardId: string;
  roomId?: string;
  isDetached?: true;
  threadId: string;
  text: string;
  createdAt: number;
  place?: CommentPlace;
  isResolved?: boolean;
}

export interface TemplateDto {
  id: string;
  name: string;
  elements: unknown[];
  updatedAt: number;
}

export const CHAT_SUMMARY_INDEX = '[updatedAt+title+id+boardId]';

export class ThinkixDB extends Dexie {
  boards!: Table<BoardDto, string>;
  metadata!: Table<MetadataDto, string>;
  chats!: Table<ChatDto, string>;
  comments!: Table<WaitingCommentDto, string>;
  templates!: Table<TemplateDto, string>;

  constructor() {
    super('thinkix-storage-v2');
    this.version(1).stores({
      boards: 'id, name, updatedAt',
      metadata: 'key',
    });
    this.version(2).stores({ chats: `id, ${CHAT_SUMMARY_INDEX}` });
    this.version(3).stores({ comments: 'id, boardId, roomId, threadId' });
    this.version(4).stores({ templates: 'id, updatedAt' });
  }
}

export const db = new ThinkixDB();
