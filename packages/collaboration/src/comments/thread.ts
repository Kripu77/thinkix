import type { CommentBody, CommentData, ThreadData } from '@liveblocks/client';
import type { BoardComment, CommentThread } from './types';

export function toCommentBody(text: string): CommentBody {
  return {
    version: 1,
    content: text.split('\n').map((line) => ({ type: 'paragraph', children: [{ text: line }] })),
  };
}

function toText({ content }: CommentBody): string {
  return content
    .map(({ children }) => children.map((child) => ('text' in child ? child.text : '')).join(''))
    .join('\n');
}

function getWrittenAt({ createdAt, metadata: { writtenAt } }: CommentData): Date {
  const isPlausible = typeof writtenAt === 'number' && writtenAt > 0 && writtenAt <= createdAt.getTime();
  return isPlausible ? new Date(writtenAt) : createdAt;
}

export const byTimeWritten = (a: BoardComment, b: BoardComment) => a.createdAt.getTime() - b.createdAt.getTime();

export function toCommentThreads(threads: ThreadData[]): CommentThread[] {
  return threads.flatMap(({ id, resolved, metadata, comments }) => {
    const [first, ...replies] = comments.flatMap((comment): BoardComment[] => {
      if (!comment.body) return [];
      return [{
        id: comment.id,
        authorId: comment.userId,
        authorName: String(comment.metadata.authorName || 'Someone'),
        isAssistant: comment.metadata.isAssistant === true,
        agentAddress: comment.metadata.agentAddress,
        text: toText(comment.body),
        createdAt: getWrittenAt(comment),
        arrivedAt: comment.createdAt,
        isEdited: comment.editedAt !== undefined,
        isWaiting: false,
      }];
    });
    if (!first) return [];
    return [{ id, isResolved: resolved, place: metadata, comments: [first, ...replies.sort(byTimeWritten)] }];
  });
}
