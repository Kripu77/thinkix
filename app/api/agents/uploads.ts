import { createHash, randomBytes } from 'node:crypto';
import { redisPrefix } from '../redis';
import { requireRedis } from './change-board';

const KEPT_SECONDS = 5 * 60;

export interface Upload {
  userId: string;
  clientId: string;
  boardId: string;
}

const toKey = (ticket: string) => `${redisPrefix('agent:upload')}:${createHash('sha256').update(ticket).digest('hex')}`;

export async function createUpload(upload: Upload): Promise<string> {
  const ticket = randomBytes(24).toString('base64url');
  await requireRedis().set(toKey(ticket), upload, { ex: KEPT_SECONDS });
  return `${process.env.BETTER_AUTH_URL}/api/agents/pictures/${ticket}`;
}

export const takeUpload = (ticket: string) => requireRedis().getdel<Upload>(toKey(ticket));
