import { ChatCircleIcon } from '@phosphor-icons/react';
import { Button, Hint, cn } from '@thinkix/ui';
import { keepBoardFocus } from '@/features/toolbar/components/keep-board-focus';
import { THEME } from '@/shared/constants';
import { useCommentMemory } from '../comment-memory';
import { useCommentStore } from '../comment-store';
import { getNewestTime } from '../unread';
import { useCommentMode } from '../use-comment-mode';

export function CommentButton() {
  const { isCommenting, toggle } = useCommentMode();
  const { room } = useCommentStore();
  const { seenAt } = useCommentMemory();
  const hasUnread = room !== null && getNewestTime(room.comments.threads, room.comments) > (seenAt[room.boardId] ?? 0);

  return (
    <Hint label="Comments" shortcut="C">
      <Button
        aria-label={hasUnread ? 'Comments, some unread' : 'Comments'}
        aria-pressed={isCommenting}
        className={cn(THEME.toolbar.button, 'relative', isCommenting && THEME.toolbar.buttonSelected)}
        onClick={toggle}
        onPointerDown={keepBoardFocus}
        size="icon"
        variant="ghost"
      >
        <ChatCircleIcon />
        {hasUnread && <span className="absolute top-1.5 right-1.5 size-2 rounded-full bg-destructive" />}
      </Button>
    </Hint>
  );
}
