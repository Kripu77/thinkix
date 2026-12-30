import { z } from 'zod';
import { createLimit, hashAddress, refuseUntil } from '../rate-limit';
import { connectRedis } from '../redis';
import { resolveVisitor } from '../visitor';
import { readPage } from './read-page';

const PREVIEWS_PER_VISITOR = 60;
const PREVIEWS_PER_ADDRESS = 180;

const requestSchema = z.object({ url: z.url({ protocol: /^https?$/ }).max(2048) });

const refuse = (status: number) => new Response(null, { status });

function isSameOrigin({ headers }: Request): boolean {
  const origin = headers.get('origin') ?? '';
  return URL.canParse(origin) && new URL(origin).host === headers.get('host');
}

async function refuseTooMany(request: Request, visitorId: string): Promise<Response | undefined> {
  const redis = connectRedis();
  if (!redis) return process.env.NODE_ENV === 'production' ? refuse(503) : undefined;
  try {
    const limits = await Promise.all([
      createLimit(redis, 'visitor-links', PREVIEWS_PER_VISITOR, '10 m').limit(visitorId),
      createLimit(redis, 'address-links', PREVIEWS_PER_ADDRESS, '10 m').limit(hashAddress(request)),
    ]);
    const tooFast = limits.find(({ success }) => !success);
    return tooFast && refuseUntil(tooFast.reset, 'Too many links at once.');
  } catch (error) {
    console.error('[link-preview] limit', error);
    return refuse(503);
  }
}

export async function POST(request: Request): Promise<Response> {
  if (!isSameOrigin(request)) return refuse(403);
  const visitor = resolveVisitor(request);
  if (!visitor) return refuse(501);

  const parsed = requestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return refuse(400);

  const refusal = await refuseTooMany(request, visitor.id);
  if (refusal) return refusal;

  // The error is not logged, because it holds the address.
  const preview = await readPage(parsed.data.url).catch(() => ({}));
  return Response.json(preview, { headers: { 'Cache-Control': 'no-store', 'Set-Cookie': visitor.setCookie } });
}
