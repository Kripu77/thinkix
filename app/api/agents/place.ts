import { createHash, randomUUID } from 'node:crypto';
import { Liveblocks, LiveblocksError } from '@liveblocks/node';
import { ThemeColorMode } from '@plait/core';
import type { AssistantComments } from '@thinkix/collaboration/comments';
import type { AgentChange, AgentEvent } from '@thinkix/collaboration/agent-change';
import { BoardDoc } from '@thinkix/collaboration/board-doc';
import { openComments } from './comments';
import { AgentRefusal, logFailure, SaveRefused } from './refusal';

const PRESENCE_SECONDS = 30;
// Shorter than the lock on a board, which must not run out during a save.
const DEADLINE = 25_000;
const NEVER_OPENED = 'This board has nothing in it online yet. Ask the person to open it once in Thinkix, then try again.';

export interface Author {
  id: string;
  name: string;
  appName: string;
  appAddress: string;
}

export interface ChangeNotice extends Omit<AgentChange, 'type' | 'appName' | 'appAddress'> {
  cursor: { x: number; y: number };
}

export interface Place {
  key: string;
  load: () => Promise<BoardDoc>;
  save: (update: Uint8Array) => Promise<void>;
  announceDrawing: (added: string[]) => Promise<void>;
  announce: (author: Author, notice: ChangeNotice) => Promise<void>;
  readComments: (author: Author) => AssistantComments | null;
}

export const hash = (value: string) => createHash('sha256').update(value).digest('hex');

function connectLiveblocks(): Liveblocks {
  const secret = process.env.LIVEBLOCKS_SECRET_KEY;
  if (!secret) throw new AgentRefusal('Shared boards are not set up on this server.', 503);
  return new Liveblocks({ secret });
}

export async function createRoom(): Promise<string> {
  const roomId = randomUUID();
  const doc = new BoardDoc();
  doc.seedIfNew([], { themeColorMode: ThemeColorMode.default });
  await connectLiveblocks().createRoom(roomId, { defaultAccesses: [] });
  await openRoom(roomId).save(doc.encode());
  return roomId;
}

export function openRoom(roomId: string): Place {
  const liveblocks = connectLiveblocks();
  const deadline = { signal: AbortSignal.timeout(DEADLINE) };
  const attempt = (sent: Promise<void>) => sent.catch((error: unknown) => logFailure('announce', error));
  const broadcast = (event: AgentEvent) => attempt(liveblocks.broadcastEvent(roomId, event, deadline));
  return {
    key: hash(`room:${roomId}`),
    async load() {
      const update = await liveblocks.getYjsDocumentAsBinaryUpdate(roomId, {}, deadline).catch((error: unknown) => {
        if (error instanceof LiveblocksError && error.status === 404) throw new AgentRefusal(NEVER_OPENED, 404);
        throw error;
      });
      const doc = BoardDoc.from(new Uint8Array(update));
      if (doc.isEmpty) throw new AgentRefusal(NEVER_OPENED, 404);
      return doc;
    },
    async save(update) {
      await liveblocks.sendYjsBinaryUpdate(roomId, update, {}, deadline).catch((error: unknown) => {
        // After a 5xx or a timeout the change may still have been saved.
        if (error instanceof LiveblocksError && error.status < 500) throw new SaveRefused();
        throw error;
      });
    },
    announceDrawing: (added) => broadcast({ type: 'agent-drawing', added }),
    async announce({ id, name, appName, appAddress }, { cursor, ...change }) {
      await Promise.all([
        attempt(liveblocks.setPresence(roomId, { userId: id, userInfo: { name }, data: { name, cursor }, ttl: PRESENCE_SECONDS }, deadline)),
        broadcast({ type: 'agent-changed', appName, appAddress, ...change }),
      ]);
    },
    readComments: (author) => openComments(liveblocks, roomId, author),
  };
}

export async function readLastOpened(roomId: string): Promise<Date | undefined> {
  try {
    const { lastConnectionAt } = await connectLiveblocks().getRoom(roomId, { signal: AbortSignal.timeout(2000) });
    return lastConnectionAt;
  } catch (error) {
    logFailure('last opened', error);
    return undefined;
  }
}

export const createAuthor = (board: { id: string; personName: string }, client: { id: string; name: string }): Author => ({
  id: `agent_${hash(`${board.id}/${client.id}`).slice(0, 16)}`,
  name: `${board.personName}’s ${client.name}`,
  appName: client.name,
  appAddress: client.id,
});
