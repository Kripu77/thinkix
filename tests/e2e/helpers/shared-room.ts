import type { Page, WebSocketRoute } from '@playwright/test';
import * as Y from 'yjs';
import { fakeLiveblocks } from './liveblocks';

const SCOPES = ['room:write', 'comments:write'];
const UPDATE_PRESENCE = 100;
const USER_JOINED = 101;
const USER_LEFT = 102;
const ROOM_STATE = 104;
const SERVER_YDOC = 300;
const FETCH_YDOC = 300;
const UPDATE_YDOC = 301;

const encode = (bytes: Uint8Array) => Buffer.from(bytes).toString('base64');
const decode = (text: string) => new Uint8Array(Buffer.from(text, 'base64'));

/** A room that keeps the board and passes every change on, so pages that join it see each other's edits and presence. */
export function createSharedRoom() {
  const doc = new Y.Doc();
  const actors = new Map<WebSocketRoute, number>();
  let actorCount = 0;
  let held: (() => void)[] | null = null;

  const send = (ws: WebSocketRoute, message: object) => ws.send(JSON.stringify(message));
  const sendToOthers = (ws: WebSocketRoute, message: object) => {
    for (const other of actors.keys()) if (other !== ws) send(other, message);
  };
  const createUser = (actor: number) => ({ id: `anon_${actor}`, info: {}, scopes: SCOPES });

  function leave(ws: WebSocketRoute) {
    const actor = actors.get(ws);
    if (actors.delete(ws)) sendToOthers(ws, { type: USER_LEFT, actor });
  }

  function enter(ws: WebSocketRoute) {
    const users = Object.fromEntries([...actors.values()].map((actor) => [actor, createUser(actor)]));
    const actor = ++actorCount;
    actors.set(ws, actor);
    send(ws, { type: ROOM_STATE, actor, nonce: 'n', scopes: SCOPES, users, meta: {} });
    sendToOthers(ws, { type: USER_JOINED, actor, ...createUser(actor) });
  }

  function passPresence(ws: WebSocketRoute, { data, targetActor }: { data: object; targetActor?: number }) {
    const message = { type: UPDATE_PRESENCE, actor: actors.get(ws), data, targetActor };
    const target = [...actors].find(([, actor]) => actor === targetActor)?.[0];
    if (target) send(target, message);
    else sendToOthers(ws, message);
  }

  async function join(page: Page) {
    let socket: WebSocketRoute | undefined;
    // Playwright does not report the socket of a page that is closed or loaded again.
    const leaveOldSocket = () => socket && leave(socket);
    page.on('close', leaveOldSocket);
    await fakeLiveblocks(page);
    await page.routeWebSocket(/liveblocks\.io/, (ws) => {
      leaveOldSocket();
      socket = ws;
      enter(ws);
      ws.onClose(() => leave(ws));

      ws.onMessage((data) => {
        if (data === 'ping') return ws.send('pong');
        for (const message of JSON.parse(String(data))) {
          const { type, vector, update } = message;
          if (type === UPDATE_PRESENCE) {
            const pass = () => passPresence(ws, message);
            if (held) held.push(pass);
            else pass();
          }
          if (type === FETCH_YDOC) {
            const missing = Y.encodeStateAsUpdate(doc, decode(vector));
            send(ws, { type: SERVER_YDOC, update: encode(missing), stateVector: encode(Y.encodeStateVector(doc)), isSync: true });
          }
          if (type === UPDATE_YDOC) {
            Y.applyUpdate(doc, decode(update));
            sendToOthers(ws, { type: SERVER_YDOC, update });
          }
        }
      });
    });

    /** The page comes back on its own, as someone the room has not seen before. */
    async function loseConnection() {
      leaveOldSocket();
      await socket?.close();
    }
    return { loseConnection };
  }

  /** A slow network: nobody hears what the others show until `run` is done. */
  async function delayPresence(run: () => Promise<unknown>) {
    held = [];
    await run();
    const waiting = held;
    held = null;
    waiting.forEach((pass) => pass());
  }

  return { join, delayPresence };
}
