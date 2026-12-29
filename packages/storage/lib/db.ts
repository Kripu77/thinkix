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
  /** On a room link, until the host's board has reached the room. */
  isUnfilled?: true;
  /** On a room link, once the board was edited alone. It only says whose copy of the room this is. */
  isDetached?: true;
}

export type ToolRun = { output: unknown } | { errorText: string };

/** The reply a chat is waiting for. Everything needed to read it again from the start after a reload. */
export interface OpenReply {
  id: string;
  /** How much of the chat was there when the reply was asked for. */
  messageCount: number;
  partCount: number;
  /** Tool calls of this reply by id. Null from before a call acts until its result is stored. */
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

/** A comment on a board that is not shared, or one its room has not confirmed yet. */
export interface WaitingCommentDto {
  id: string;
  boardId: string;
  /** The room it is for. Its ids are only ever sent there. */
  roomId?: string;
  /** Changed after the board left that room, so it stays private until the board is shared again. */
  isDetached?: true;
  threadId: string;
  text: string;
  createdAt: number;
  /** On the comment that starts a thread, like `isResolved`. */
  place?: CommentPlace;
  isResolved?: boolean;
}

export const CHAT_SUMMARY_INDEX = '[updatedAt+title+id+boardId]';

export class ThinkixDB extends Dexie {
  boards!: Table<BoardDto, string>;
  metadata!: Table<MetadataDto, string>;
  chats!: Table<ChatDto, string>;
  comments!: Table<WaitingCommentDto, string>;

  constructor() {
    super('thinkix-storage-v2');
    this.version(1).stores({
      boards: 'id, name, updatedAt',
      metadata: 'key',
    });
    this.version(2).stores({ chats: `id, ${CHAT_SUMMARY_INDEX}` });
    this.version(3).stores({ comments: 'id, boardId, roomId, threadId' });
  }
}

export const db = new ThinkixDB();
