import { LiveblocksError, type Liveblocks } from '@liveblocks/node';
import type { AssistantComments } from '@thinkix/collaboration/comments';
import { toCommentBody, toCommentThreads } from '@thinkix/collaboration/comments/thread';
import type { Author } from './place';
import { AgentRefusal, logFailure } from './refusal';

const NOT_REACHED = 'Comments could not be reached. Try again in a minute.';
const NOT_TAKEN = 'This reply was not sent. Shared boards may be out of comments for this month. Tell the person, so they can reply in Thinkix.';

const isStatus = (error: unknown, from: number, to = from) =>
  error instanceof LiveblocksError && error.status >= from && error.status <= to;

export function openComments(liveblocks: Liveblocks, roomId: string, { id: userId, name, appAddress }: Author): AssistantComments {
  const ask = async <Answer>(request: Promise<Answer>, refusal = NOT_REACHED): Promise<Answer> => {
    try {
      return await request;
    } catch (error) {
      logFailure('comments', error);
      throw new AgentRefusal(isStatus(error, 400, 499) ? refusal : NOT_REACHED);
    }
  };

  return {
    isConnected: () => true,
    async list() {
      const { data } = await ask(liveblocks.getThreads({ roomId }));
      return toCommentThreads(data);
    },
    async get(threadId) {
      const missing = (error: unknown) => {
        if (isStatus(error, 404)) return undefined;
        throw error;
      };
      const thread = await ask(liveblocks.getThread({ roomId, threadId }).catch(missing));
      return thread && toCommentThreads([thread])[0];
    },
    async reply(threadId, text) {
      const data = { userId, body: toCommentBody(text), metadata: { authorName: name, agentAddress: appAddress } };
      await ask(liveblocks.createComment({ roomId, threadId, data }), NOT_TAKEN);
    },
    async setResolved(threadId, isResolved) {
      const change = { roomId, threadId, data: { userId } };
      await ask(isResolved ? liveblocks.markThreadAsResolved(change) : liveblocks.markThreadAsUnresolved(change));
    },
  };
}
