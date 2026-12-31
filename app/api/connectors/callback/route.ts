import { NextResponse } from 'next/server';
import { isSignInReady, readPerson } from '../../auth/auth';
import { APPS } from '../apps';
import { finishLogin } from '../login';
import { forgetLogin, readLogin, type PendingLogin } from '../login-cookie';
import { saveConnection } from '../store';

async function connect(request: Request, login: PendingLogin): Promise<'connected' | 'cancelled'> {
  const answer = new URL(request.url).searchParams;
  const person = isSignInReady() && (await readPerson(request, ''));
  if (!person || person.plan === 'guest' || person.userId !== login.userId) throw new Error('Someone else signed in.');
  if (answer.get('error') === 'access_denied') return 'cancelled';

  const app = APPS[login.connector];
  const tokens = await finishLogin(app, login.notes, answer);
  const accountName = await app.readAccountName(tokens.access_token).catch(() => undefined);
  await saveConnection(login, tokens, accountName);
  return 'connected';
}

const readPending = (request: Request) => {
  try {
    return readLogin(request);
  } catch {
    return undefined;
  }
};

export async function GET(request: Request) {
  const login = readPending(request);
  const back = new URL(login?.returnTo ?? '/connectors', process.env.BETTER_AUTH_URL ?? request.url);
  try {
    if (!login) throw new Error('No login is waiting.');
    back.searchParams.set(await connect(request, login), login.connector);
  } catch (error) {
    // The SDK repeats the app's answer in its messages, so log only a name.
    console.error('[connectors] login', (error as Error).name);
    back.searchParams.set('failed', login?.connector ?? 'login');
  }
  const response = NextResponse.redirect(back, 303);
  response.headers.set('Cache-Control', 'no-store');
  forgetLogin(response);
  return response;
}
