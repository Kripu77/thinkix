import * as decoding from 'lib0/decoding';
import * as encoding from 'lib0/encoding';
import type { Answer } from '@thinkix/storage';
import type { CloudBoard } from './sync-store';

const TIMEOUT_MS = 60_000;
// Browsers refuse a larger body from a page that is closing.
const MAX_KEEPALIVE_BYTES = 60_000;

export class SyncRefusal extends Error {
  constructor(readonly reason: string) {
    super(reason);
  }
}

async function call(accountId: string, path: string, method = 'GET', body?: Uint8Array): Promise<Response> {
  const request = fetch(`/api/sync${path}`, {
    method,
    headers: { 'x-thinkix-account': accountId },
    body: body as BodyInit | undefined,
    cache: 'no-store',
    keepalive: method !== 'GET' && (body?.byteLength ?? 0) < MAX_KEEPALIVE_BYTES,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const response = await request.catch((error) => {
    throw error instanceof TypeError ? new SyncRefusal('offline') : error;
  });
  if (response.ok) return response;
  const { reason }: { reason?: string } = await response.json().catch(() => ({}));
  throw new SyncRefusal(reason ?? (response.status === 413 ? 'too-big' : 'failed'));
}

const readBytes = async (response: Response) => decoding.createDecoder(new Uint8Array(await response.arrayBuffer()));

interface Cloud {
  boards: CloudBoard[];
  hasAgents: boolean;
  collectionsVersion?: string;
}

export async function listCloudBoards(accountId: string): Promise<Cloud> {
  return (await call(accountId, '')).json();
}

export async function readCloudBoard(accountId: string, boardId: string) {
  const decoder = await readBytes(await call(accountId, `/boards/${boardId}`));
  return { docId: decoding.readVarString(decoder), doc: decoding.readVarUint8Array(decoder) };
}

export async function postBoard(
  accountId: string,
  boardId: string,
  { docId, update, vector }: { docId: string; update: Uint8Array; vector: Uint8Array },
): Promise<Answer> {
  const encoder = encoding.createEncoder();
  encoding.writeVarString(encoder, docId);
  encoding.writeVarUint8Array(encoder, update);
  encoding.writeVarUint8Array(encoder, vector);
  const decoder = await readBytes(await call(accountId, `/boards/${boardId}`, 'POST', encoding.toUint8Array(encoder)));
  return {
    version: decoding.readVarString(decoder),
    serverVector: decoding.readVarUint8Array(decoder),
    missing: decoding.readVarUint8Array(decoder),
  };
}

export const deleteCloudBoard = (accountId: string, boardId: string) => call(accountId, `/boards/${boardId}`, 'DELETE');

async function readCollectionsAnswer(response: Response) {
  const decoder = await readBytes(response);
  return { version: decoding.readVarString(decoder), doc: decoding.readVarUint8Array(decoder) };
}

export const readCloudCollections = async (accountId: string) => readCollectionsAnswer(await call(accountId, '/collections'));

export const postCollections = async (accountId: string, doc: Uint8Array) =>
  readCollectionsAnswer(await call(accountId, '/collections', 'POST', doc));
