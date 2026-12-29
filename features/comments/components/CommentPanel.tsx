import { useState, type ReactNode } from 'react';
import { XIcon } from '@phosphor-icons/react';
import { useOptionalYjsCollaboration } from '@thinkix/collaboration';
import type { CommentThread } from '@thinkix/collaboration/comments';
import { Button, Hint, ToggleGroup, ToggleGroupItem, cn } from '@thinkix/ui';
import { THEME } from '@/shared/constants';
import { isUnsent, type BoardComments } from '../board-comments';
import { CommentAvatar, CommentByline } from './CommentAuthor';

const FILTERS = { open: 'Open', resolved: 'Resolved' };

type CommentFilter = keyof typeof FILTERS;

const getThreads = ({ threads }: BoardComments, filter: CommentFilter) =>
  threads.filter(({ isResolved }) => isResolved === (filter === 'resolved'));

interface CommentPanelProps {
  /** Null until they can be reached. */
  comments: BoardComments | null;
  /** Where the list and an open comment do not fit side by side, the list gives way. */
  isCommentOpen: boolean;
  onSelect: (thread: CommentThread) => void;
  onClose: () => void;
}

function Message({ children }: { children: ReactNode }) {
  return <p className="px-2 py-1 text-sm text-muted-foreground">{children}</p>;
}

function NotConnected() {
  const collaboration = useOptionalYjsCollaboration();
  if (collaboration?.status !== 'disconnected') return <Message>Connecting…</Message>;
  return (
    <>
      <Message>This board isn’t connected, so its comments can’t be shown.</Message>
      <Button className="mx-2 mb-1 self-start" onClick={collaboration.reconnect} variant="outline">
        Try again
      </Button>
    </>
  );
}

interface ThreadListProps extends Pick<CommentPanelProps, 'onSelect'> {
  comments: BoardComments;
  filter: CommentFilter;
}

function ThreadList({ comments, filter, onSelect }: ThreadListProps) {
  const threads = getThreads(comments, filter);
  if (threads.length === 0) {
    if (comments.isLoading) return <Message>Loading comments…</Message>;
    if (comments.hasLoadError) return <Message>Comments couldn’t load. Check your connection.</Message>;
    return <Message>{filter === 'open' ? 'Click the board to add a comment.' : 'No resolved comments.'}</Message>;
  }

  return (
    <ul className="flex min-h-0 flex-col overflow-y-auto overscroll-contain">
      {threads.map((thread) => {
        const [first, ...replies] = thread.comments;
        return (
          <li key={thread.id}>
            <button
              className="flex w-full gap-2.5 rounded-md p-2 text-left outline-none transition-colors duration-150 hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
              onClick={() => onSelect(thread)}
              type="button"
            >
              <CommentAvatar {...first} />
              <span className="min-w-0 flex-1">
                <CommentByline comment={first} isUnsent={isUnsent(comments, first)} />
                <span className="line-clamp-2 text-sm break-words">{first.text}</span>
                {replies.length > 0 && (
                  <span className="text-xs text-muted-foreground">
                    {replies.length === 1 ? '1 reply' : `${replies.length} replies`}
                  </span>
                )}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export function CommentPanel({ comments, isCommentOpen, onSelect, onClose }: CommentPanelProps) {
  const [filter, setFilter] = useState<CommentFilter>('open');

  const renderBody = () => {
    if (!comments) return <NotConnected />;
    return <ThreadList comments={comments} filter={filter} onSelect={onSelect} />;
  };

  return (
    <aside
      aria-label="Comments"
      className={cn(
        THEME.surface.floating,
        'absolute top-18 right-4 z-40 flex max-h-[60%] w-72 flex-col gap-1 p-2',
        '@max-2xl:top-auto @max-2xl:right-2 @max-2xl:bottom-18 @max-2xl:left-2 @max-2xl:max-h-[40%] @max-2xl:w-auto',
        isCommentOpen && '@max-5xl:hidden',
      )}
    >
      <div className="flex items-center justify-between pl-2">
        <h2 className="text-sm font-medium">Comments</h2>
        <div className="flex items-center gap-1">
          {comments && (
            <ToggleGroup
              aria-label="Which comments to show"
              className="flex gap-0.5"
              onValueChange={setFilter}
              value={filter}
            >
              {(Object.keys(FILTERS) as CommentFilter[]).map((name) => {
                const count = name === filter ? 0 : getThreads(comments, name).length;
                return (
                  <ToggleGroupItem className="h-7 w-auto gap-1 px-2 text-xs" key={name} value={name}>
                    {FILTERS[name]}
                    {count > 0 && <span className="text-muted-foreground tabular-nums">{count}</span>}
                  </ToggleGroupItem>
                );
              })}
            </ToggleGroup>
          )}
          <Hint label="Close" shortcut="C">
            <Button aria-label="Close comments" onClick={onClose} size="icon-sm" variant="ghost">
              <XIcon />
            </Button>
          </Hint>
        </div>
      </div>
      {renderBody()}
    </aside>
  );
}
