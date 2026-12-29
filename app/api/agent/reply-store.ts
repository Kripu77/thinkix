import { connectRedis, redisPrefix } from '../redis';

// Each write is one paid command. It is also how a running reply notices that it was stopped.
const WRITE_EVERY_MS = 2000;
const READ_EVERY_MS = 1000;
// A running reply writes even when it has nothing new, so silence means its server is gone.
const SILENT_AFTER_MS = 10_000;
const RUNNING_SECONDS = 360;
const KEEP_AFTER_END_SECONDS = 300;
const CLAIM_SECONDS = RUNNING_SECONDS + KEEP_AFTER_END_SECONDS;
// In one step, so a stop or a second request cannot come between the claim and the list.
const START_SCRIPT = `
if not redis.call('SET', KEYS[2], 1, 'NX', 'EX', ARGV[2]) then return 0 end
redis.call('RPUSH', KEYS[1], '')
redis.call('EXPIRE', KEYS[1], ARGV[1])
return 1`;
const END = 'data: [DONE]\n\n';
const CUT_OFF = `data: ${JSON.stringify({ type: 'finish', finishReason: 'interrupted' })}\n\n${END}`;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// The visitor comes from the signed cookie, so nobody can name another visitor's reply.
const keyOf = (visitorId: string, replyId: string) => `${redisPrefix('reply')}:${visitorId}:${replyId}`;
const claimKeyOf = (key: string) => `${key}:claim`;

export interface Recording {
  /** Resolves once the whole reply is stored, or no longer can be. */
  store: (stream: ReadableStream<string>) => Promise<void>;
}

/**
 * 'refused' when this id was already asked for or stopped: two answers must never share one stored reply.
 * Undefined when the reply cannot be stored, and it then lives only as long as its connection.
 * `onStop` runs when the visitor stops the reply, and `onLost` when the store fails half way.
 */
export async function recordReply(
  visitorId: string,
  replyId: string,
  { onStop, onLost }: { onStop: () => void; onLost: () => void },
): Promise<Recording | 'refused' | undefined> {
  // A write that is tried again could be stored twice.
  const redis = connectRedis({ retries: 0 });
  if (!redis) return undefined;
  const key = keyOf(visitorId, replyId);
  try {
    const isNew = await redis.eval(START_SCRIPT, [key, claimKeyOf(key)], [RUNNING_SECONDS, CLAIM_SECONDS]);
    if (!isNew) return 'refused';
  } catch (error) {
    console.error('[agent] reply store', error);
    return undefined;
  }

  const store = async (stream: ReadableStream<string>) => {
    let unsaved = '';
    let isEnded = false;
    const reading = stream
      .pipeTo(new WritableStream({ write: (text) => void (unsaved += text) }))
      .catch(() => undefined)
      .then(() => {
        isEnded = true;
      });

    try {
      while (true) {
        await Promise.race([reading, sleep(WRITE_EVERY_MS)]);
        const isLast = isEnded;
        const text = unsaved;
        unsaved = '';
        const length = await redis.rpushx(key, text);
        if (length === 0) return onStop();
        if (isLast) return void (await redis.expire(key, KEEP_AFTER_END_SECONDS));
      }
    } catch (error) {
      console.error('[agent] reply store', error);
      onLost();
      await redis.del(key).catch(() => undefined);
    }
  };
  return { store };
}

/** Everything the reply has said so far, then the rest as it comes. Undefined when it is not stored. */
export async function readReply(visitorId: string, replyId: string): Promise<ReadableStream<string> | undefined> {
  const redis = connectRedis();
  const key = keyOf(visitorId, replyId);
  const first = await redis?.lrange<string>(key, 0, -1);
  if (!redis || !first?.length) return undefined;

  let read = first.length;
  let text = first.join('');
  let heardAt = Date.now();

  return new ReadableStream<string>({
    start: (controller) => controller.enqueue(text),
    async pull(controller) {
      if (text.endsWith(END)) return controller.close();
      await sleep(READ_EVERY_MS);
      // Starts at an item already read, so an empty answer means the reply was stopped.
      const [known, ...added] = await redis.lrange<string>(key, read - 1, -1);
      if (known === undefined) return controller.close();
      if (added.length > 0) heardAt = Date.now();
      read += added.length;
      text = Date.now() - heardAt > SILENT_AFTER_MS ? CUT_OFF : added.join('');
      controller.enqueue(text);
    },
  });
}

/** Also holds for a reply whose request is still on its way to the server. */
export async function stopReply(visitorId: string, replyId: string): Promise<void> {
  const key = keyOf(visitorId, replyId);
  await connectRedis()?.multi().del(key).set(claimKeyOf(key), 1, { ex: CLAIM_SECONDS }).exec();
}
