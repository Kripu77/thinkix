import { NextResponse, type NextRequest } from 'next/server';
import { resolveVisitor } from '@/app/api/visitor';

export const config = { matcher: '/' };

export function proxy(request: NextRequest) {
  const response = NextResponse.next();
  const visitor = resolveVisitor(request);
  if (visitor) {
    response.headers.append('Set-Cookie', visitor.setCookie);
    // A shared cache would hand one visitor's cookie to others.
    response.headers.set('Cache-Control', 'private, no-cache');
  }
  return response;
}
