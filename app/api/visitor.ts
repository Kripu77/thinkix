import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { NextRequest } from 'next/server';

const COOKIE = 'thinkix_visitor';
const VERSION = 'v1';
const MAX_AGE_SECONDS = 400 * 24 * 60 * 60;
const MIN_SECRET_LENGTH = 32;

const isProduction = () => process.env.NODE_ENV === 'production';

export interface Visitor {
  id: string;
  /** Send as `Set-Cookie` on every response, so the browser keeps the visitor. */
  setCookie: string;
}

function readSecret(): string | undefined {
  const secret = process.env.VISITOR_SECRET?.trim();
  if (secret && secret.length >= MIN_SECRET_LENGTH) return secret;
  return isProduction() ? undefined : 'local-development-only';
}

function seal(id: string, secret: string): string {
  const content = `${VERSION}.${id}`;
  return `${content}.${createHmac('sha256', secret).update(content).digest('base64url')}`;
}

function readId(request: Request, secret: string): string | undefined {
  const value = new NextRequest(request.url, { headers: request.headers }).cookies.get(COOKIE)?.value;
  const id = value?.split('.')[1];
  if (!value || !id) return undefined;
  const given = Buffer.from(value);
  const expected = Buffer.from(seal(id, secret));
  return given.length === expected.length && timingSafeEqual(given, expected) ? id : undefined;
}

/** Who sent the request, or a new visitor. Undefined when a production server has no usable `VISITOR_SECRET`. */
export function resolveVisitor(request: Request): Visitor | undefined {
  const secret = readSecret();
  if (!secret) return undefined;

  const id = readId(request, secret) ?? `anon_${randomUUID()}`;
  const attributes = `Path=/; Max-Age=${MAX_AGE_SECONDS}; HttpOnly; SameSite=Lax`;
  const secure = isProduction() ? '; Secure' : '';
  return { id, setCookie: `${COOKIE}=${seal(id, secret)}; ${attributes}${secure}` };
}
