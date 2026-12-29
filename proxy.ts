import { NextResponse, type NextRequest } from 'next/server';
import { resolveVisitor } from '@/app/api/visitor';

export const config = { matcher: ['/', '/plan'] };

export function proxy(request: NextRequest) {
  const response = NextResponse.next();
  const visitor = resolveVisitor(request);
  if (visitor) {
    response.headers.append('Set-Cookie', visitor.setCookie);
    response.headers.set('Cache-Control', 'private, no-cache');
  }
  return response;
}
