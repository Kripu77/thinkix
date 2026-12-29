import { Avatar } from '@thinkix/collaboration';
import { LogoMark } from '@thinkix/ui';
import type { BoardComment } from '@thinkix/collaboration/comments';
import { formatAge } from '../format-age';

export type CommentAuthor = Pick<BoardComment, 'authorId' | 'authorName' | 'isAssistant'>;

export function CommentAvatar({ authorId, authorName, isAssistant }: CommentAuthor) {
  if (!isAssistant) return <Avatar name={authorName} userId={authorId} />;
  return <LogoMark className="size-6 shrink-0" />;
}

interface CommentBylineProps {
  comment: BoardComment;
  isUnsent: boolean;
}

export function CommentByline({ comment, isUnsent }: CommentBylineProps) {
  const { authorName, createdAt, isAssistant, isEdited } = comment;
  return (
    <span className="flex min-w-0 flex-1 items-baseline gap-1.5 text-xs text-muted-foreground">
      <span className="truncate text-sm font-medium text-foreground">{isAssistant ? 'Thinkix' : authorName}</span>
      {isAssistant && <span className="truncate">for {authorName}</span>}
      <time className="shrink-0" dateTime={createdAt.toISOString()} title={createdAt.toLocaleString()}>
        {formatAge(createdAt)}
      </time>
      {isEdited && <span className="shrink-0">edited</span>}
      {isUnsent && <span className="shrink-0 text-foreground">Not sent yet</span>}
    </span>
  );
}
