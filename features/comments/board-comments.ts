import {
  byTimeWritten,
  createCommentId,
  createThreadId,
  type BoardComment,
  type CommentPlace,
  type CommentThread,
} from '@thinkix/collaboration/comments';
import {
  addWaitingComment,
  editWaitingComment,
  removeWaitingComment,
  updateWaitingThread,
  type WaitingComment,
} from '@thinkix/storage';
import { toast } from '@thinkix/ui';

export const STICKY = { duration: Infinity, closeButton: true };

export interface CommentUser {
  /** Empty until a room has answered. */
  id: string;
  name: string;
}

export interface BoardComments {
  threads: CommentThread[];
  user: CommentUser;
  /** The board is not shared, so nobody else can read these. */
  isPrivate: boolean;
  /** What the room holds can be changed. What only waits here can be changed while it cannot. */
  isOnline: boolean;
  isLoading: boolean;
  hasLoadError: boolean;
  /** Returns the new thread's id at once. */
  createThread: (place: CommentPlace, text: string) => string;
  reply: (threadId: string, text: string) => void;
  edit: (threadId: string, commentId: string, text: string) => Promise<void>;
  remove: (threadId: string, commentId: string) => void;
  setResolved: (threadId: string, isResolved: boolean) => void;
  movePin: (threadId: string, x: number, y: number) => void;
}

/** The room takes this change now, or the comment still waits here where nobody else can change it. */
export const canChange = ({ isOnline }: BoardComments, { isWaiting }: BoardComment) => isOnline !== isWaiting;

export const isUnsent = ({ isPrivate, isOnline }: BoardComments, { isWaiting }: BoardComment) =>
  isWaiting && !isPrivate && !isOnline;

const keep = (comment: Omit<WaitingComment, 'id' | 'createdAt'>) => {
  addWaitingComment({ ...comment, id: createCommentId(), createdAt: Date.now() }).catch(() =>
    toast.error('Your browser couldn’t keep this comment', { ...STICKY, description: comment.text }),
  );
};

/** Changes to what waits in this browser. `roomId` is where new comments are to go, if the board is shared. */
export function createWaitingChanges(waiting: WaitingComment[], boardId: string, roomId?: string) {
  return {
    createThread: (place: CommentPlace, text: string) => {
      const threadId = createThreadId();
      keep({ boardId, roomId, threadId, place, text });
      return threadId;
    },
    reply: (threadId: string, text: string) => {
      const thread = waiting.find((comment) => comment.threadId === threadId);
      keep({ boardId, roomId: thread?.roomId ?? roomId, threadId, text });
    },
    edit: (_threadId: string, commentId: string, text: string) => editWaitingComment(commentId, text),
    remove: (_threadId: string, commentId: string) => void removeWaitingComment(commentId),
    setResolved: (threadId: string, isResolved: boolean) => void updateWaitingThread(threadId, { isResolved }),
    movePin: (threadId: string, x: number, y: number) => {
      const place = waiting.find((comment) => comment.threadId === threadId && comment.place)?.place;
      if (place) void updateWaitingThread(threadId, { place: { ...place, x, y } });
    },
  };
}

/** The room's threads, with what it does not have yet added where it belongs. */
export function addWaiting(threads: CommentThread[], waiting: WaitingComment[], user: CommentUser): CommentThread[] {
  const arrivedIds = new Set(threads.flatMap(({ comments }) => comments.map(({ id }) => id)));
  const missing = waiting.filter(({ id }) => !arrivedIds.has(id));

  const toComment = ({ id, text, createdAt }: WaitingComment): BoardComment => ({
    id,
    authorId: user.id,
    authorName: user.name,
    isAssistant: false,
    text,
    createdAt: new Date(createdAt),
    arrivedAt: new Date(createdAt),
    isEdited: false,
    isWaiting: true,
  });
  const getReplies = (id: string) => missing.filter(({ threadId, place }) => threadId === id && !place).map(toComment);

  const started = missing.flatMap((start): CommentThread[] => {
    const { threadId: id, place, isResolved = false } = start;
    if (!place || threads.some((thread) => thread.id === id)) return [];
    return [{ id, place, isResolved, comments: [toComment(start), ...getReplies(id)] }];
  });
  const answered = threads.map((thread): CommentThread => {
    const [first, ...replies] = thread.comments;
    return { ...thread, comments: [first, ...[...replies, ...getReplies(thread.id)].sort(byTimeWritten)] };
  });
  return [...answered, ...started];
}
