import { Ratelimit } from '@upstash/ratelimit';
import { requireRedis } from '../agents/change-board';
import { AgentRefusal } from '../agents/refusal';
import { redisPrefix } from '../redis';

const CALLS_PER_MINUTE = 60;
const WRITES_PER_MINUTE = 20;

async function count(kind: 'calls' | 'writes', amount: number, userId: string): Promise<void> {
  const limiter = Ratelimit.fixedWindow(amount, '1 m');
  // The library lets requests through on its own timeout.
  const limit = new Ratelimit({ redis: requireRedis(), limiter, prefix: redisPrefix(`limit:agent-${kind}`), timeout: 0 });
  const { success } = await limit.limit(userId);
  if (!success) throw new AgentRefusal(`That is more than ${amount} ${kind} in a minute. Wait a minute, then go on.`, 429);
}

export async function checkLimits(userId: string, isWrite: boolean): Promise<void> {
  await count('calls', CALLS_PER_MINUTE, userId);
  if (isWrite) await count('writes', WRITES_PER_MINUTE, userId);
}
