import { ChatCircleIcon } from '@phosphor-icons/react';
import { ToolbarButton } from '@/features/toolbar/components/ToolbarButton';
import { keepBoardFocus } from '@/features/toolbar/components/keep-board-focus';
import { COMMAND_KEYS } from '@/shared/constants';
import { useCommentMemory } from '../comment-memory';
import { useCommentStore } from '../comment-store';
import { getNewestTime } from '../unread';
import { useCommentMode } from '../use-comment-mode';

export function CommentButton() {
  const { isCommenting, toggle } = useCommentMode();
  const { source } = useCommentStore();
  const { seenAt } = useCommentMemory();
  const hasUnread = source !== null && getNewestTime(source.comments.threads, source.comments) > (seenAt[source.boardId] ?? 0);
  const openCount = source?.comments.threads.filter(({ isResolved }) => !isResolved).length ?? 0;
  const label = ['Comments', openCount > 0 && `${openCount} open`, hasUnread && 'some unread'].filter(Boolean).join(', ');

  return (
    <ToolbarButton
      aria-label={label}
      className="w-auto min-w-9 gap-1 px-2"
      isActive={isCommenting}
      label="Comments"
      onClick={toggle}
      onPointerDown={keepBoardFocus}
      shortcut={COMMAND_KEYS.comment}
    >
      <span className="relative">
        <ChatCircleIcon />
        {hasUnread && <span className="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-destructive" />}
      </span>
      {openCount > 0 && <span className="text-xs tabular-nums">{openCount}</span>}
    </ToolbarButton>
  );
}
