import { NextResponse, type NextRequest } from 'next/server';
import { resolveVisitor } from '@/app/api/visitor';

export const config = { matcher: '/' };

// The page arrives before any API call, so calls made together already share one visitor.
export function proxy(request: NextRequest) {
  const response = NextResponse.next();
  const visitor = resolveVisitor(request);
  if (visitor) {
    response.headers.append('Set-Cookie', visitor.setCookie);
    // The page is prerendered as cacheable, and a shared cache would hand one visitor's cookie to others.
    response.headers.set('Cache-Control', 'private, no-cache');
  }
  return response;
}
