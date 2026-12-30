import {
  ArrowCounterClockwiseIcon,
  CheckCircleIcon,
  DotsThreeIcon,
  PencilSimpleIcon,
  TrashIcon,
} from '@phosphor-icons/react';
import type { BoardComment, CommentThread } from '@thinkix/collaboration/comments';
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Hint,
  toast,
} from '@thinkix/ui';
import { usesTouch } from '@/features/agent/components/uses-touch';
import { canChange, isUnsent, type BoardComments } from '../board-comments';
import { useCommentStore } from '../comment-store';
import { CommentAvatar, CommentByline } from './CommentAuthor';
import { CommentComposer } from './CommentComposer';

interface CommentItemProps {
  comment: BoardComment;
  comments: BoardComments;
  draft?: string;
  onDraftChange: (text?: string) => void;
  onEdit: (text: string) => void;
  onDelete: () => void;
}

function CommentItem({ comment, comments, draft, onDraftChange, onEdit, onDelete }: CommentItemProps) {
  const isOwn = comment.authorId === comments.user.id;
  const isLocked = !canChange(comments, comment);

  return (
    <li className="flex gap-2.5">
      <CommentAvatar {...comment} />
      <div className="min-w-0 flex-1">
        <div className="flex h-6 items-center gap-1">
          <CommentByline comment={comment} isUnsent={isUnsent(comments, comment)} />
          {isOwn && (
            <DropdownMenu>
              <Hint label="More">
                <DropdownMenuTrigger asChild>
                  <Button aria-label="Comment options" className="text-muted-foreground" size="icon-sm" variant="ghost">
                    <DotsThreeIcon />
                  </Button>
                </DropdownMenuTrigger>
              </Hint>
              <DropdownMenuContent align="end">
                {!comment.isAssistant && (
                  <DropdownMenuItem disabled={isLocked} onClick={() => onDraftChange(comment.text)}>
                    <PencilSimpleIcon />
                    Edit
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem disabled={isLocked} onClick={onDelete}>
                  <TrashIcon />
                  Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
        {draft === undefined ? (
          <p className="text-sm break-words whitespace-pre-wrap">{comment.text}</p>
        ) : (
          <CommentComposer
            autoFocus
            isDisabled={isLocked}
            label="Edit comment"
            onCancel={() => onDraftChange()}
            onSend={(text) => (text === comment.text ? onDraftChange() : onEdit(text))}
            onTextChange={onDraftChange}
            text={draft}
          />
        )}
      </div>
    </li>
  );
}

interface CommentThreadCardProps {
  thread: CommentThread;
  comments: BoardComments;
}

export function CommentThreadCard({ thread, comments }: CommentThreadCardProps) {
  const { drafts, setDraft, close } = useCommentStore();
  const ResolveIcon = thread.isResolved ? ArrowCounterClockwiseIcon : CheckCircleIcon;

  const toggleResolved = () => {
    comments.setResolved(thread.id, !thread.isResolved);
    if (!thread.isResolved) close();
  };

  const saveEdit = async (commentId: string, text: string) => {
    try {
      await comments.edit(thread.id, commentId, text);
      setDraft(commentId);
    } catch {
      toast.error('Your change wasn’t saved. Try again.');
    }
  };

  return (
    <>
      <div className="flex items-center justify-between border-b py-1.5 pr-1.5 pl-3">
        <h2 className="text-sm font-medium">{thread.isResolved ? 'Resolved' : 'Comment'}</h2>
        <Button disabled={!canChange(comments, thread.comments[0])} onClick={toggleResolved} size="sm" variant="ghost">
          <ResolveIcon />
          {thread.isResolved ? 'Reopen' : 'Resolve'}
        </Button>
      </div>
      <ul className="flex max-h-72 min-h-0 flex-col gap-4 overflow-y-auto overscroll-contain p-3">
        {thread.comments.map((comment) => (
          <CommentItem
            comment={comment}
            comments={comments}
            draft={drafts[comment.id]}
            key={comment.id}
            onDelete={() => comments.remove(thread.id, comment.id)}
            onDraftChange={(text) => setDraft(comment.id, text)}
            onEdit={(text) => void saveEdit(comment.id, text)}
          />
        ))}
      </ul>
      <div className="border-t p-2 pl-3">
        <CommentComposer
          autoFocus={!usesTouch()}
          label="Reply"
          onSend={(text) => {
            setDraft(thread.id);
            comments.reply(thread.id, text);
          }}
          onTextChange={(text) => setDraft(thread.id, text)}
          text={drafts[thread.id] ?? ''}
        />
        {!comments.isPrivate && !comments.isOnline && (
          <p className="pt-1 text-xs text-muted-foreground" role="status">
            Not connected. Replies wait here until they can be sent. Resolving and editing need a connection.
          </p>
        )}
      </div>
    </>
  );
}
