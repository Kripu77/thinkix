import type { AssistantUsage } from '@thinkix/ai';
import { readAllowance, type Allowance } from '../allowance';
import { readPerson } from '../auth/auth';
import { isDatabaseConfigured } from '../db/client';
import { hideValues } from '../db/hide-values';
import { MODEL } from './models';

export function toUsage({ plan, limit, used, resetsAt }: Allowance, isLongChat?: boolean): AssistantUsage {
  const left = used < limit ? limit - used : 0n;
  return {
    plan,
    usedShare: Number(used) / Number(limit),
    messagesLeft: Number(left / MODEL.typicalMessageCost),
    isLongChat,
    resetsAt: resetsAt?.getTime(),
  };
}

export async function readUsage(request: Request, visitorId: string): Promise<AssistantUsage | undefined> {
  if (!isDatabaseConfigured()) return undefined;
  try {
    return toUsage(await readAllowance(await readPerson(request, visitorId)));
  } catch (error) {
    console.error('[agent] usage', hideValues(error));
    return undefined;
  }
}
