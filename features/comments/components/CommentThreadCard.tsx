import {
  ArrowCounterClockwiseIcon,
  CheckCircleIcon,
  DotsThreeIcon,
  PencilSimpleIcon,
  TrashIcon,
} from '@phosphor-icons/react';
import type { BoardComment, BoardComments, CommentThread } from '@thinkix/collaboration/comments';
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Hint,
} from '@thinkix/ui';
import { CommentAvatar, CommentByline } from './CommentAuthor';
import { CommentComposer } from './CommentComposer';

/** Unsent text by the id of the thread it answers or the comment it changes. */
export type CommentDrafts = Record<string, string | undefined>;

interface CommentItemProps {
  comment: BoardComment;
  isOwn: boolean;
  draft?: string;
  onDraftChange: (text?: string) => void;
  onEdit: (text: string) => void;
  onDelete: () => void;
}

function CommentItem({ comment, isOwn, draft, onDraftChange, onEdit, onDelete }: CommentItemProps) {
  return (
    <li className="flex gap-2.5">
      <CommentAvatar {...comment} />
      <div className="min-w-0 flex-1">
        <div className="flex h-6 items-center gap-1">
          <CommentByline comment={comment} />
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
                  <DropdownMenuItem onClick={() => onDraftChange(comment.text)}>
                    <PencilSimpleIcon />
                    Edit
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem onClick={onDelete}>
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
            label="Edit comment"
            onCancel={() => onDraftChange()}
            onSend={(text) => {
              onDraftChange();
              if (text !== comment.text) onEdit(text);
            }}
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
  drafts: CommentDrafts;
  onDraftChange: (id: string, text?: string) => void;
  onClose: () => void;
}

export function CommentThreadCard({ thread, comments, drafts, onDraftChange, onClose }: CommentThreadCardProps) {
  const ResolveIcon = thread.isResolved ? ArrowCounterClockwiseIcon : CheckCircleIcon;

  const toggleResolved = () => {
    comments.setResolved(thread.id, !thread.isResolved);
    if (!thread.isResolved) onClose();
  };

  return (
    <>
      <div className="flex items-center justify-between border-b py-1.5 pr-1.5 pl-3">
        <h2 className="text-sm font-medium">{thread.isResolved ? 'Resolved' : 'Comment'}</h2>
        <Button onClick={toggleResolved} size="sm" variant="ghost">
          <ResolveIcon />
          {thread.isResolved ? 'Reopen' : 'Resolve'}
        </Button>
      </div>
      <ul className="flex max-h-72 flex-col gap-4 overflow-y-auto overscroll-contain p-3">
        {thread.comments.map((comment) => (
          <CommentItem
            comment={comment}
            draft={drafts[comment.id]}
            isOwn={comment.authorId === comments.userId}
            key={comment.id}
            onDelete={() => comments.remove(thread.id, comment.id)}
            onDraftChange={(text) => onDraftChange(comment.id, text)}
            onEdit={(text) => comments.edit(thread.id, comment.id, text)}
          />
        ))}
      </ul>
      <div className="border-t p-2 pl-3">
        <CommentComposer
          label="Reply"
          onSend={(text) => {
            onDraftChange(thread.id);
            comments.reply(thread.id, text);
          }}
          onTextChange={(text) => onDraftChange(thread.id, text)}
          text={drafts[thread.id] ?? ''}
        />
      </div>
    </>
  );
}
