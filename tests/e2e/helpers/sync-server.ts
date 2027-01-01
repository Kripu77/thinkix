import { randomUUID } from 'node:crypto';
import type { Browser, Page, Route } from '@playwright/test';
import * as decoding from 'lib0/decoding';
import * as encoding from 'lib0/encoding';
import * as Y from 'yjs';
import { openPro } from './open-pro';

interface CloudBoard {
  docId: string;
  ydoc: Y.Doc;
  version: string;
  isDeleted: boolean;
}

export interface SentRequest {
  method: string;
  account: string;
  boardId?: string;
}

const toBody = (text: string, ...parts: Uint8Array[]) => {
  const encoder = encoding.createEncoder();
  encoding.writeVarString(encoder, text);
  parts.forEach((part) => encoding.writeVarUint8Array(encoder, part));
  return Buffer.from(encoding.toUint8Array(encoder));
};

export function createSyncServer() {
  const accounts = new Map<string, Map<string, CloudBoard>>();
  const collections = new Map<string, { ydoc: Y.Doc; version: string }>();
  const requests: SentRequest[] = [];
  const server = { requests, refusal: undefined as string | undefined, join, collections, boardsOf, shapesOf, change };

  function boardsOf(account: string) {
    const boards = accounts.get(account) ?? new Map<string, CloudBoard>();
    accounts.set(account, boards);
    return boards;
  }

  function shapesOf(account: string, boardId: string) {
    const elements = boardsOf(account).get(boardId)!.ydoc.getMap<{ shape?: string }>('elements');
    return [...elements.values()].map(({ shape }) => shape).sort();
  }

  function change(account: string, boardId: string, edit: (ydoc: Y.Doc) => void) {
    const board = boardsOf(account).get(boardId)!;
    edit(board.ydoc);
    board.version = randomUUID();
  }

  function answerCollections(route: Route, account: string) {
    const kept = collections.get(account) ?? { ydoc: new Y.Doc(), version: '' };
    const sent = route.request().postDataBuffer();
    if (sent) {
      Y.applyUpdate(kept.ydoc, new Uint8Array(sent));
      kept.version = randomUUID();
      collections.set(account, kept);
    }
    return route.fulfill({ body: toBody(kept.version, Y.encodeStateAsUpdate(kept.ydoc)) });
  }

  function answer(route: Route, account: string, boardId: string | undefined) {
    const boards = boardsOf(account);
    if (!boardId) {
      const rows = [...boards].map(([id, { ydoc, version, isDeleted }]) => (
        { id, name: isDeleted ? '' : ydoc.getMap('meta').get('name'), version, isDeleted }
      ));
      return route.fulfill({ json: { boards: rows, collectionsVersion: collections.get(account)?.version } });
    }
    const refuse = (status: number, reason: string) => route.fulfill({ status, json: { reason } });
    const method = route.request().method();
    const found = boards.get(boardId);
    if (method === 'DELETE') {
      boards.set(boardId, { docId: '', ydoc: new Y.Doc(), version: randomUUID(), isDeleted: true });
      return route.fulfill({ status: 204 });
    }
    if (found?.isDeleted) return refuse(410, 'deleted');
    if (method === 'GET') return found ? route.fulfill({ body: toBody(found.docId, Y.encodeStateAsUpdate(found.ydoc)) }) : refuse(404, 'not-found');
    if (server.refusal) return refuse(409, server.refusal);

    const decoder = decoding.createDecoder(new Uint8Array(route.request().postDataBuffer()!));
    const docId = decoding.readVarString(decoder);
    const board = found ?? { docId, ydoc: new Y.Doc(), version: '', isDeleted: false };
    if (board.docId !== docId) return refuse(409, 'other-document');
    Y.applyUpdate(board.ydoc, decoding.readVarUint8Array(decoder));
    board.version = randomUUID();
    boards.set(boardId, board);
    const missing = Y.encodeStateAsUpdate(board.ydoc, decoding.readVarUint8Array(decoder));
    return route.fulfill({ body: toBody(board.version, Y.encodeStateVector(board.ydoc), missing) });
  }

  async function join(browser: Browser, id = 'sam') {
    const context = await browser.newContext();
    const device = { page: undefined as unknown as Page, account: id as string | null, isOffline: false, beforeAnswer: async () => {}, openTab };

    async function openTab() {
      const page = await context.newPage();
      await openPro(page);
      await page.route('**/api/auth/get-session', (route) =>
        route.fulfill({ json: device.account && { user: { id: device.account, name: device.account, email: `${device.account}@example.com` } } }),
      );
      await page.route('**/api/auth/sign-out', (route) => {
        device.account = null;
        return route.fulfill({ json: {} });
      });
      await page.route('**/api/account', (route) =>
        route.fulfill({ json: { hasGitHub: false, isSupporter: false, pro: { source: 'stripe', state: 'active' } } }),
      );
      await page.route(/\/api\/sync(\/|$)/, async (route) => {
        const [, boardId] = /boards\/(.+)$/.exec(route.request().url()) ?? [];
        const account = route.request().headers()['x-thinkix-account'];
        requests.push({ method: route.request().method(), account, boardId });
        if (device.isOffline) return route.abort('internetdisconnected');
        if (account !== device.account) return route.fulfill({ status: 401, json: { reason: 'signed-out' } });
        await device.beforeAnswer();
        if (route.request().url().endsWith('/collections')) return answerCollections(route, account);
        return answer(route, account, boardId);
      });
      return page;
    }

    device.page = await openTab();
    return device;
  }

  return server;
}
