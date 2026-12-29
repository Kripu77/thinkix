import { expect, it } from 'vitest';
import type { CommentData } from '@liveblocks/client';
import { toCommentThreads } from '../src/comments/thread';

const ARRIVED = Date.UTC(2026, 0, 2);
const EARLIER = Date.UTC(2026, 0, 1);

function comment(id: string, arrivedAt: number, writtenAt?: unknown): CommentData {
  return {
    type: 'comment', id, threadId: 'th_1', roomId: 'room', userId: 'anon_1',
    createdAt: new Date(arrivedAt), reactions: [], attachments: [],
    metadata: { authorName: 'Brave Otter', writtenAt } as CommentData['metadata'],
    body: { version: 1, content: [] },
  };
}

function read(...comments: CommentData[]) {
  const createdAt = new Date(ARRIVED);
  const [thread] = toCommentThreads([
    { type: 'thread', id: 'th_1', roomId: 'room', createdAt, updatedAt: createdAt, resolved: false, metadata: { x: 0, y: 0 }, comments },
  ]);
  return thread.comments;
}

it.each([
  ['an earlier time', EARLIER, EARLIER],
  ['no time', undefined, ARRIVED],
  ['a time after it arrived', ARRIVED + 1, ARRIVED],
  ['a time that is no date', Number.NaN, ARRIVED],
  ['text', '2020', ARRIVED],
])('dates a comment that claims %s', (_name, claimed, shown) => {
  const [first] = read(comment('cm_1', ARRIVED, claimed));
  expect(first.createdAt.getTime()).toBe(shown);
  expect(first.arrivedAt.getTime()).toBe(ARRIVED);
});

it('orders replies by when they were written, but never moves one above the comment it answers', () => {
  const comments = read(
    comment('cm_start', ARRIVED),
    comment('cm_online', ARRIVED + 5000),
    comment('cm_offline', ARRIVED + 9000, ARRIVED + 1000),
    comment('cm_too_early', ARRIVED + 9500, EARLIER),
  );
  expect(comments.map(({ id }) => id)).toEqual(['cm_start', 'cm_too_early', 'cm_offline', 'cm_online']);
});
