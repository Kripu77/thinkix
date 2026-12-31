import { NextRequest, type NextResponse } from 'next/server';
import type { Access, ConnectorId } from '../../../features/connectors/catalog';
import { readBareAddress } from '../auth/address';
import type { LoginNotes } from './login';
import { open, seal } from './seal';

const COOKIE = 'thinkix_connecting';
const PLACE = 'login';
const MAX_AGE_SECONDS = 10 * 60;

export interface PendingLogin {
  connector: ConnectorId;
  access: Access;
  userId: string;
  returnTo: string;
  notes: LoginNotes;
}

const writeCookie = (response: NextResponse, value: string, maxAge: number) =>
  response.cookies.set(COOKIE, value, {
    path: '/api/connectors',
    domain: readBareAddress()?.hostname,
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge,
  });

export function keepLogin(response: NextResponse, login: PendingLogin): void {
  const endsAt = Date.now() + MAX_AGE_SECONDS * 1000;
  const { sealed, keyVersion } = seal(JSON.stringify({ login, endsAt }), PLACE);
  writeCookie(response, `${keyVersion}.${sealed}`, MAX_AGE_SECONDS);
}

export const forgetLogin = (response: NextResponse) => writeCookie(response, '', 0);

export function readPendingLogin(request: Request): PendingLogin | undefined {
  const value = new NextRequest(request.url, { headers: request.headers }).cookies.get(COOKIE)?.value;
  if (!value) return undefined;
  const [keyVersion, sealed] = value.split('.');
  try {
    const { login, endsAt } = JSON.parse(open({ sealed, keyVersion: Number(keyVersion) }, PLACE));
    return Date.now() < endsAt ? login : undefined;
  } catch {
    return undefined;
  }
}
