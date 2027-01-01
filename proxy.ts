import { NextResponse, type NextRequest } from 'next/server';
import { resolveVisitor } from '@/app/api/visitor';

export const config = {
  matcher: ['/', '/plan', { source: '/:path*', has: [{ type: 'query', key: 'room' }] }],
};

export function proxy(request: NextRequest) {
  const response = NextResponse.next();
  const visitor = resolveVisitor(request);
  if (visitor) {
    response.headers.append('Set-Cookie', visitor.setCookie);
    response.headers.set('Cache-Control', 'private, no-cache');
  }
  // Anyone with a room link can edit the board, so search must not list it.
  if (request.nextUrl.searchParams.has('room')) response.headers.set('X-Robots-Tag', 'noindex');
  return response;
}
