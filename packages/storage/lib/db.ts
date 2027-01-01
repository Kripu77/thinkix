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
  isLocalOnly?: true;
  ownerId?: string;
  createdAt: number;
  updatedAt: number;
  editedAt?: number;
}

export interface MetadataDto {
  key: string;
  value: string;
  isUnfilled?: true;
  isDetached?: true;
  isJoined?: true;
  openedAt?: number;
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

export type SyncProblem = 'too-big' | 'full' | 'invalid' | 'resend';

export interface SyncMarkDto {
  boardId: string;
  accountId: string;
  docId: string;
  rowUpdatedAt: number;
  unsentId?: string;
  version?: string;
  serverVector?: Uint8Array;
  problem?: SyncProblem;
  isDeleted?: true;
}

export interface SyncDocDto {
  boardId: string;
  doc: Uint8Array;
}

export interface CollectionsDto {
  ownerId: string;
  accountId?: string;
  docId: string;
  doc: Uint8Array;
  version?: string;
  unsentId?: string;
}

export interface PictureDto {
  boardId: string;
  takenFrom: number;
  editedAt: number;
  blob?: Blob;
  frame?: { x: number; y: number; width: number; height: number };
  paper?: string;
}

export const CHAT_SUMMARY_INDEX = '[updatedAt+title+id+boardId]';
export const BOARD_LIST_INDEX = '[updatedAt+id+name+createdAt]';

export class ThinkixDB extends Dexie {
  boards!: Table<BoardDto, string>;
  metadata!: Table<MetadataDto, string>;
  chats!: Table<ChatDto, string>;
  comments!: Table<WaitingCommentDto, string>;
  templates!: Table<TemplateDto, string>;
  syncMarks!: Table<SyncMarkDto, string>;
  syncDocs!: Table<SyncDocDto, string>;
  collections!: Table<CollectionsDto, string>;
  pictures!: Table<PictureDto, string>;

  constructor() {
    super('thinkix-storage-v2');
    this.version(1).stores({
      boards: 'id, name, updatedAt',
      metadata: 'key',
    });
    this.version(2).stores({ chats: `id, ${CHAT_SUMMARY_INDEX}` });
    this.version(3).stores({ comments: 'id, boardId, roomId, threadId' });
    this.version(4).stores({ templates: 'id, updatedAt' });
    this.version(5).stores({ syncMarks: 'boardId, accountId', syncDocs: 'boardId' });
    this.version(6).stores({ boards: `id, name, updatedAt, [id+ownerId], ${BOARD_LIST_INDEX}` });
    this.version(7).stores({ collections: 'ownerId', pictures: 'boardId, [boardId+takenFrom]' });
  }
}

export const db = new ThinkixDB();
