import type { BoardComments, CommentThread } from '@thinkix/collaboration/comments';

/** When someone else last wrote in these threads. Liveblocks' own read marks need a token for every room. */
export function getNewestTime(threads: CommentThread[], { userId }: Pick<BoardComments, 'userId'>): number {
  const times = threads.flatMap(({ comments }) =>
    comments.filter(({ authorId }) => authorId !== userId).map(({ createdAt }) => createdAt.getTime()),
  );
  return Math.max(0, ...times);
}
