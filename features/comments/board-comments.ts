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
  detachFromRoom,
  editWaitingComment,
  removeWaitingComment,
  updateWaitingThread,
  type WaitingComment,
} from '@thinkix/storage';
import { toast } from '@thinkix/ui';

export const STICKY = { duration: Infinity, closeButton: true };

export interface CommentUser {
  id: string;
  name: string;
}

export interface BoardComments {
  threads: CommentThread[];
  user: CommentUser;
  isPrivate: boolean;
  isOnline: boolean;
  isLoading: boolean;
  hasLoadError: boolean;
  createThread: (place: CommentPlace, text: string) => string;
  reply: (threadId: string, text: string) => void;
  edit: (threadId: string, commentId: string, text: string) => Promise<void>;
  remove: (threadId: string, commentId: string) => void;
  setResolved: (threadId: string, isResolved: boolean) => void;
  movePin: (threadId: string, x: number, y: number) => void;
}

export const canChange = ({ isOnline }: BoardComments, { isWaiting }: BoardComment) => isOnline !== isWaiting;

export const isUnsent = ({ isPrivate, isOnline }: BoardComments, { isWaiting }: BoardComment) =>
  isWaiting && !isPrivate && !isOnline;

async function keep(comment: Omit<WaitingComment, 'id' | 'createdAt'>) {
  try {
    if (!comment.roomId) await detachFromRoom(comment.threadId);
    await addWaitingComment({ ...comment, id: createCommentId(), createdAt: Date.now() });
  } catch {
    toast.error('Your browser couldn’t keep this comment', { ...STICKY, description: comment.text });
  }
}

export function createWaitingChanges(waiting: WaitingComment[], boardId: string, roomId?: string) {
  const detachIfPrivate = async (threadId: string) => {
    if (!roomId) await detachFromRoom(threadId);
  };

  return {
    createThread: (place: CommentPlace, text: string) => {
      const threadId = createThreadId();
      void keep({ boardId, roomId, threadId, place, text });
      return threadId;
    },
    reply: (threadId: string, text: string) => void keep({ boardId, roomId, threadId, text }),
    edit: async (threadId: string, commentId: string, text: string) => {
      await detachIfPrivate(threadId);
      await editWaitingComment(commentId, text);
    },
    remove: async (threadId: string, commentId: string) => {
      await detachIfPrivate(threadId);
      await removeWaitingComment(commentId);
    },
    setResolved: async (threadId: string, isResolved: boolean) => {
      await detachIfPrivate(threadId);
      await updateWaitingThread(threadId, { isResolved });
    },
    movePin: async (threadId: string, x: number, y: number) => {
      const place = waiting.find((comment) => comment.threadId === threadId && comment.place)?.place;
      if (!place) return;
      await detachIfPrivate(threadId);
      await updateWaitingThread(threadId, { place: { ...place, x, y } });
    },
  };
}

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
