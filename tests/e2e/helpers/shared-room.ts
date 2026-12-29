import type { Page, WebSocketRoute } from '@playwright/test';
import * as Y from 'yjs';
import { fakeLiveblocks } from './liveblocks';

const SCOPES = ['room:write', 'comments:write'];
const ROOM_STATE = 104;
const SERVER_YDOC = 300;
const FETCH_YDOC = 300;
const UPDATE_YDOC = 301;

const encode = (bytes: Uint8Array) => Buffer.from(bytes).toString('base64');
const decode = (text: string) => new Uint8Array(Buffer.from(text, 'base64'));

/** A room that keeps the board and passes every change on, so pages that join it see each other's edits. */
export function createSharedRoom() {
  const doc = new Y.Doc();
  const sockets = new Set<WebSocketRoute>();

  async function join(page: Page) {
    await fakeLiveblocks(page);
    await page.routeWebSocket(/liveblocks\.io/, (ws) => {
      const send = (message: object) => ws.send(JSON.stringify(message));
      sockets.add(ws);
      ws.onClose(() => void sockets.delete(ws));
      send({ type: ROOM_STATE, actor: sockets.size, nonce: 'n', scopes: SCOPES, users: {}, meta: {} });

      ws.onMessage((data) => {
        if (data === 'ping') return ws.send('pong');
        for (const { type, vector, update } of JSON.parse(String(data))) {
          if (type === FETCH_YDOC) {
            const missing = Y.encodeStateAsUpdate(doc, decode(vector));
            send({ type: SERVER_YDOC, update: encode(missing), stateVector: encode(Y.encodeStateVector(doc)), isSync: true });
          }
          if (type === UPDATE_YDOC) {
            Y.applyUpdate(doc, decode(update));
            for (const other of sockets) {
              if (other !== ws) other.send(JSON.stringify({ type: SERVER_YDOC, update }));
            }
          }
        }
      });
    });
  }

  return { join };
}
