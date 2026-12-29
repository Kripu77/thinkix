import type { CommentBody, ThreadData } from '@liveblocks/client';
import type { BoardComment, CommentThread } from './types';

export function toCommentBody(text: string): CommentBody {
  return {
    version: 1,
    content: text.split('\n').map((line) => ({ type: 'paragraph', children: [{ text: line }] })),
  };
}

export function toText({ content }: CommentBody): string {
  return content
    .map(({ children }) => children.map((child) => ('text' in child ? child.text : '')).join(''))
    .join('\n');
}

export function toCommentThreads(threads: ThreadData[]): CommentThread[] {
  return threads.flatMap(({ id, resolved, metadata, comments }) => {
    const [first, ...replies] = comments.flatMap((comment): BoardComment[] => {
      if (!comment.body) return [];
      return [{
        id: comment.id,
        authorId: comment.userId,
        authorName: String(comment.metadata.authorName || 'Someone'),
        isAssistant: comment.metadata.isAssistant === true,
        text: toText(comment.body),
        createdAt: comment.createdAt,
        isEdited: comment.editedAt !== undefined,
      }];
    });
    return first ? [{ id, isResolved: resolved, place: metadata, comments: [first, ...replies] }] : [];
  });
}
