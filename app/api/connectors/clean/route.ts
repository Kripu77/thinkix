import { createHash, timingSafeEqual } from 'node:crypto';
import { endUnused } from '../store';

const hash = (text: string) => createHash('sha256').update(text).digest();

function isFromCron(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  const given = request.headers.get('authorization') ?? '';
  return Boolean(secret) && timingSafeEqual(hash(given), hash(`Bearer ${secret}`));
}

export async function GET(request: Request) {
  if (!isFromCron(request)) return new Response(null, { status: 401 });
  await endUnused();
  return new Response(null, { status: 204 });
}
