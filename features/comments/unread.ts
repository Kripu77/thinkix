import type { CommentThread } from '@thinkix/collaboration/comments';
import type { BoardComments } from './board-comments';

export function getNewestTime(threads: CommentThread[], { user }: Pick<BoardComments, 'user'>): number {
  const times = threads.flatMap(({ comments }) =>
    comments.filter(({ authorId }) => authorId !== user.id).map(({ arrivedAt }) => arrivedAt.getTime()),
  );
  return Math.max(0, ...times);
}
