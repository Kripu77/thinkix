import type { AssistantComments, CommentPlace, CommentThread } from '@thinkix/collaboration/comments';
import { useCommentStore } from '@/features/comments/comment-store';
import { pluralize, succeed, type CommandContext } from '../commands/command';
import { findElement } from '../element-tree';
import { serializeElement } from '../serializer';
import type { Folder } from './folder';

const RESOLVED = 'resolved';
const PREVIEW_LENGTH = 80;
const MAX_NAME_LENGTH = 50;

interface Location {
  room: AssistantComments;
  isInResolved: boolean;
  threadId?: string;
}

function locate(path: string[], { boards, currentBoardId, currentBoardName }: CommandContext): Location {
  const [first] = path;
  const board = boards.find(({ id }) => id === first) ?? boards.find(({ name }) => name === first);
  const isBoardLeftOut = first === undefined || first === RESOLVED || first.startsWith('th_');
  if (!board && !isBoardLeftOut) throw new Error('No such board');
  if (board && board.id !== currentBoardId) {
    throw new Error(`Only the open board’s comments can be reached, and that is “${currentBoardName}”`);
  }

  const { source } = useCommentStore.getState();
  if (!source?.assistant || source.boardId !== currentBoardId) {
    throw new Error('This board is not shared, and only a shared board’s comments can be reached. The person can share it with Collaborate');
  }
  if (!source.assistant.isConnected()) throw new Error('The shared board is not connected right now. Try again later');

  const rest = board ? path.slice(1) : path;
  const isInResolved = rest[0] === RESOLVED;
  const [threadId, ...extra] = isInResolved ? rest.slice(1) : rest;
  if (extra.length > 0) throw new Error('No such comment');
  return { room: source.assistant, isInResolved, threadId };
}

async function openThread(path: string[], ctx: CommandContext): Promise<{ room: AssistantComments; thread: CommentThread }> {
  const { room, threadId } = locate(path, ctx);
  if (!threadId) throw new Error('A comment id is needed. Use ls comments/ to see them');
  const thread = await room.get(threadId);
  if (!thread) throw new Error('No such comment');
  return { room, thread };
}

const toLine = (text: string) => text.replace(/\s+/g, ' ').trim();

// Both come from the author's browser, so neither proves who wrote it.
function describeAuthor({ authorName, isAssistant }: CommentThread['comments'][number]): string {
  const name = JSON.stringify(toLine(authorName).slice(0, MAX_NAME_LENGTH));
  return isAssistant ? `${name}, posted as Thinkix` : name;
}

function describePlace({ x, y, elementId }: CommentPlace, { board }: CommandContext): string {
  if (!elementId) return `at ${Math.round(x)},${Math.round(y)}`;
  const match = findElement(board.children, elementId);
  return match ? `on ${toLine(serializeElement(match.element, 'summary', board.children))}` : 'on a deleted element';
}

function describeThread(thread: CommentThread, ctx: CommandContext): string {
  const [first, ...replies] = thread.comments;
  const text = toLine(first.text);
  const preview = text.length > PREVIEW_LENGTH ? `${text.slice(0, PREVIEW_LENGTH)}…` : text;
  return [
    thread.id,
    thread.isResolved ? 'resolved' : 'open',
    `by ${describeAuthor(first)}`,
    JSON.stringify(preview),
    describePlace(thread.place, ctx),
    ...(replies.length > 0 ? [pluralize(replies.length, 'reply', 'replies')] : []),
  ].join(' | ');
}

export const comments: Folder = {
  async list(path, ctx) {
    const { room, isInResolved, threadId } = locate(path, ctx);
    const threads = await room.list();
    const listed = threads.filter(({ id, isResolved }) => (threadId ? id === threadId : isResolved === isInResolved));
    if (threadId && listed.length === 0) throw new Error('No such comment');

    const lines = listed.map((thread) => describeThread(thread, ctx));
    if (listed.length === 0) lines.push(isInResolved ? 'No resolved comments.' : 'No open comments.');
    const resolvedCount = threads.filter(({ isResolved }) => isResolved).length;
    if (!isInResolved && !threadId && resolvedCount > 0) {
      lines.push(`${RESOLVED}/ (${pluralize(resolvedCount, 'comment')})`);
    }
    const kind = isInResolved ? 'resolved comment' : 'open comment';
    return succeed(lines.join('\n'), { summary: `Found ${pluralize(listed.length, threadId ? 'comment' : kind)}` });
  },

  async read(path, ctx) {
    const { thread } = await openThread(path, ctx);
    const entries = thread.comments.map((comment) => {
      const time = comment.createdAt.toISOString().slice(0, 16).replace('T', ' ');
      // Quoted, so text cannot pass itself off as another comment.
      const quoted = comment.text.replace(/^/gm, '> ');
      return `${describeAuthor(comment)}, ${time} UTC${comment.isEdited ? ' (edited)' : ''}\n${quoted}`;
    });
    const header = `${thread.id} | ${thread.isResolved ? 'resolved' : 'open'} | ${describePlace(thread.place, ctx)}`;
    return succeed([header, ...entries].join('\n\n'), {
      summary: `Read a comment by ${describeAuthor(thread.comments[0])}`,
    });
  },

  async search(path, ctx, words) {
    const pattern = words.join(' ');
    const { room, isInResolved, threadId } = locate(path, ctx);
    const matches = (await room.list()).filter(
      ({ id, isResolved, comments: entries }) =>
        (!threadId || id === threadId) &&
        (!isInResolved || isResolved) &&
        entries.some(({ text }) => text.toLowerCase().includes(pattern.toLowerCase())),
    );
    const lines = matches.map((thread) => describeThread(thread, ctx));
    return succeed(lines.join('\n') || `No comments matching "${pattern}"`, {
      summary: `Found ${pluralize(matches.length, 'comment')} for “${pattern}”`,
    });
  },

  async append(path, ctx, text) {
    const { room, thread } = await openThread(path, ctx);
    await room.reply(thread.id, text);
    return succeed(`Replied to ${thread.id} as Thinkix`, {
      summary: `Replied to a comment by ${describeAuthor(thread.comments[0])}`,
    });
  },

  async move(from, ctx, to) {
    const { room, thread } = await openThread(from, ctx);
    const target = locate(to, ctx);
    if (target.threadId && target.threadId !== thread.id) {
      throw new Error('Comments can only move into or out of resolved/, and keep their id');
    }
    await room.setResolved(thread.id, target.isInResolved);
    const verb = target.isInResolved ? 'Resolved' : 'Reopened';
    return succeed(`${verb} ${thread.id}`, { summary: `${verb} a comment by ${describeAuthor(thread.comments[0])}` });
  },

  async copy() {
    throw new Error('Comments cannot be copied');
  },
};
