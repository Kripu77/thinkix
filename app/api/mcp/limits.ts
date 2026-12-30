import { Ratelimit } from '@upstash/ratelimit';
import { requireRedis } from '../agents/change-board';
import { AgentRefusal } from '../agents/refusal';
import { redisPrefix } from '../redis';

const CALLS_PER_MINUTE = 60;
const WRITES_PER_MINUTE = 20;
const BOARDS_PER_DAY = 10;

async function count(kind: 'calls' | 'writes' | 'boards', amount: number, userId: string): Promise<void> {
  const period = kind === 'boards' ? 'day' : 'minute';
  const limiter = Ratelimit.fixedWindow(amount, period === 'day' ? '1 d' : '1 m');
  // The library lets requests through on its own timeout.
  const limit = new Ratelimit({ redis: requireRedis(), limiter, prefix: redisPrefix(`limit:agent-${kind}`), timeout: 0 });
  const { success } = await limit.limit(userId);
  if (!success) throw new AgentRefusal(`That is more than ${amount} ${kind} in a ${period}. Wait a ${period}, then go on.`, 429);
}

export async function checkLimits(userId: string, isWrite: boolean): Promise<void> {
  await count('calls', CALLS_PER_MINUTE, userId);
  if (isWrite) await count('writes', WRITES_PER_MINUTE, userId);
}

export const checkNewBoards = (userId: string) => count('boards', BOARDS_PER_DAY, userId);
