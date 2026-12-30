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
    resetsAt: resetsAt && resetsAt > new Date() ? resetsAt.getTime() : undefined,
  };
}

function readCity({ headers }: Request): string {
  const city = decodeURIComponent(headers.get('x-vercel-ip-city') ?? '');
  return [city, headers.get('x-vercel-ip-country')].filter(Boolean).join(', ');
}

export async function readStatus(request: Request, visitorId: string): Promise<{ usage?: AssistantUsage; city?: string }> {
  if (!isDatabaseConfigured()) return {};
  try {
    const person = await readPerson(request, visitorId);
    const usage = toUsage(await readAllowance(person));
    return person.plan === 'pro' ? { usage, city: readCity(request) || undefined } : { usage };
  } catch (error) {
    console.error('[agent] usage', hideValues(error));
    return {};
  }
}
