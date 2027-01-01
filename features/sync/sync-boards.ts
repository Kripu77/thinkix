import * as Y from 'yjs';
import {
  createSyncedDoc,
  forgetDeletion,
  keepDeletedBoard,
  listUnsyncedBoards,
  readDocToSend,
  readMarks,
  readSyncAccount,
  removeSentBoard,
  saveAnswer,
  saveCloudBoard,
  saveProblem,
  useBoardStore,
  type SyncMark,
  type SyncProblem,
} from '@thinkix/storage';
import { giveCollectionsTo, readCollectionsToSend, saveCloudCollections } from '@thinkix/storage/collections';
import { toast } from '@thinkix/ui';
import { readSupport, refreshSession, useAccountStore } from '@/features/account/account-store';
import { canSync, whileClosed } from './open-boards';
import { deleteCloudBoard, listCloudBoards, postBoard, postCollections, readCloudBoard, readCloudCollections, SyncRefusal } from './sync-api';
import { useSyncStore, type CloudBoard } from './sync-store';

const MAX_BOARD_BYTES = 4_000_000;
const PROBLEMS = ['too-big', 'full', 'invalid', 'resend'];

const isProblem = (reason: string): reason is SyncProblem => PROBLEMS.includes(reason);

async function exchangeBoard(accountId: string, boardId: string): Promise<void> {
  const local = await readDocToSend(accountId, boardId);
  if (!local) return;
  const { mark, doc } = local;
  if (doc.byteLength > MAX_BOARD_BYTES) throw new SyncRefusal('too-big');

  const vector = Y.encodeStateVectorFromUpdate(doc);
  const send = (update: Uint8Array) => postBoard(accountId, boardId, { docId: mark.docId, update, vector });
  const { serverVector } = mark;
  const answer = serverVector
    ? await send(Y.diffUpdate(doc, serverVector)).catch((error) => {
        if (error instanceof SyncRefusal && error.reason === 'resend') return send(doc);
        throw error;
      })
    : await send(doc);
  await saveAnswer(mark, answer);
}

async function dropDeletedBoard(boardId: string): Promise<void> {
  if (await whileClosed(boardId, () => removeSentBoard(boardId, true))) return;
  const kept = await keepDeletedBoard(boardId);
  if (!kept) return;
  toast(`“${kept.before}” was deleted on another device`, { description: `Your copy stays here as “${kept.name}”.` });
}

const STOPS = ['signed-out', 'needs-pro', 'too-many', 'busy', 'offline'];

async function carryOnAfter(step: Promise<void>): Promise<void> {
  try {
    await step;
  } catch (error) {
    if (error instanceof SyncRefusal && STOPS.includes(error.reason)) throw error;
    console.error('This did not sync:', error);
  }
}

async function syncBoard(accountId: string, boardId: string): Promise<void> {
  try {
    await exchangeBoard(accountId, boardId);
  } catch (error) {
    if (!(error instanceof SyncRefusal)) throw error;
    const { reason } = error;
    if (reason === 'deleted') await dropDeletedBoard(boardId);
    else if (reason === 'other-document') {
      await saveCloudBoard(accountId, boardId, await readCloudBoard(accountId, boardId));
    } else if (isProblem(reason)) await saveProblem(boardId, reason);
    else throw error;
  }
}

async function sendDeletion(accountId: string, boardId: string): Promise<void> {
  await deleteCloudBoard(accountId, boardId);
  await forgetDeletion(boardId);
}

interface Pass {
  isFull: boolean;
  isRetry?: boolean;
}

async function readCloud(accountId: string) {
  const cloud = await listCloudBoards(accountId);
  useSyncStore.setState({ hasAgents: cloud.hasAgents });
  return cloud;
}

async function syncCollections(accountId: string, isPro: boolean, cloudVersion?: string): Promise<void> {
  const row = await readCollectionsToSend(accountId);
  if (isPro && row?.unsentId) await saveCloudCollections(accountId, await postCollections(accountId, row.doc), row.unsentId);
  else if (cloudVersion && cloudVersion !== row?.version) await saveCloudCollections(accountId, await readCloudCollections(accountId));
}

async function runPass(accountId: string, { isFull, isRetry }: Pass): Promise<void> {
  const isPro = useAccountStore.getState().support?.pro !== undefined;
  await giveCollectionsTo(accountId);
  const { boards: cloudBoards, collectionsVersion } = isFull ? await readCloud(accountId) : { boards: [] };
  await carryOnAfter(syncCollections(accountId, isPro, collectionsVersion));
  const cloud = new Map(cloudBoards.map((board) => [board.id, board]));
  if (isPro) for (const { id } of await listUnsyncedBoards(accountId)) await carryOnAfter(createSyncedDoc(accountId, id));

  const marks = await readMarks(accountId);
  if (isFull) showCloudBoards(cloudBoards, marks);
  const isBehind = ({ boardId, unsentId, version, problem }: SyncMark) => {
    if (problem && (!isFull || isRetry)) return false;
    const found = cloud.get(boardId);
    return unsentId !== undefined || (found !== undefined && found.version !== version);
  };
  const waiting = marks.filter((mark) => mark.isDeleted || cloud.get(mark.boardId)?.isDeleted || (isPro && isBehind(mark)));
  for (const [done, { boardId, isDeleted }] of waiting.entries()) {
    if (waiting.length > 1) useSyncStore.setState({ progress: { done, total: waiting.length } });
    if (isDeleted) await carryOnAfter(sendDeletion(accountId, boardId));
    else if (cloud.get(boardId)?.isDeleted) await carryOnAfter(dropDeletedBoard(boardId));
    else await carryOnAfter(syncBoard(accountId, boardId));
  }
}

function showCloudBoards(cloudBoards: CloudBoard[], marks: SyncMark[]): void {
  const here = new Set([...marks.map(({ boardId }) => boardId), ...useBoardStore.getState().boards.map(({ id }) => id)]);
  useSyncStore.setState({ cloudBoards: cloudBoards.filter(({ id, isDeleted }) => !isDeleted && !here.has(id)) });
}

function explainStop(error: unknown): void {
  const reason = error instanceof SyncRefusal ? error.reason : undefined;
  if (reason === 'signed-out') refreshSession();
  if (reason === 'needs-pro') void readSupport();
  if (!reason) console.error('Sync stopped:', error);
}

export async function syncBoards(pass: Pass): Promise<{ hasSentTooMany: boolean }> {
  const { session } = useAccountStore.getState();
  if (!canSync() || session.status !== 'signed-in' || (await readSyncAccount()) !== session.id) {
    return { hasSentTooMany: false };
  }
  try {
    // Each pass sees what the last one sent, from any tab.
    await navigator.locks.request('thinkix-sync', () => runPass(session.id, pass));
    return { hasSentTooMany: false };
  } catch (error) {
    explainStop(error);
    return { hasSentTooMany: error instanceof SyncRefusal && error.reason === 'too-many' };
  } finally {
    useSyncStore.setState({ progress: undefined });
  }
}

export async function bringCloudBoard(accountId: string, id: string): Promise<void> {
  await saveCloudBoard(accountId, id, await readCloudBoard(accountId, id));
  const { refreshBoards, switchBoard } = useBoardStore.getState();
  useSyncStore.setState(({ cloudBoards }) => ({ arrivedId: id, cloudBoards: cloudBoards.filter((board) => board.id !== id) }));
  await refreshBoards();
  await switchBoard(id);
}

export async function openCloudBoard({ id, name }: Pick<CloudBoard, 'id' | 'name'>): Promise<void> {
  const { session } = useAccountStore.getState();
  if (session.status !== 'signed-in' || !useSyncStore.getState().isOn) {
    toast.error(`“${name}” is no longer in this browser`);
    await useBoardStore.getState().refreshBoards();
    return;
  }
  try {
    await bringCloudBoard(session.id, id);
  } catch (error) {
    explainStop(error);
    toast.error(`“${name}” did not open`, { description: 'Check your connection, then try again.' });
  }
}
