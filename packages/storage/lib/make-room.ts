import { db } from './db';

const storage = { isFull: false };

export const isStorageFull = () => storage.isFull;

const isQuotaError = (error: unknown) =>
  error instanceof Error && (error.name === 'QuotaExceededError' || (error as { inner?: Error }).inner?.name === 'QuotaExceededError');

// Pictures can be drawn again, so they make room for everything else.
export async function makeRoomFor<Result>(save: () => PromiseLike<Result>): Promise<Result> {
  try {
    return await save();
  } catch (error) {
    if (!isQuotaError(error)) throw error;
    storage.isFull = true;
    if ((await db.pictures.count()) === 0) throw error;
    await db.pictures.clear();
    return save();
  }
}
