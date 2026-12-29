import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { clearPerson, type Person } from '../allowance';
import * as schema from '../db/auth-schema';
import { connectDatabase } from '../db/client';

const SETTINGS = [
  'DATABASE_URL',
  'BETTER_AUTH_SECRET',
  'BETTER_AUTH_URL',
  'GITHUB_CLIENT_ID',
  'GITHUB_CLIENT_SECRET',
  'GOOGLE_CLIENT_ID',
  'GOOGLE_CLIENT_SECRET',
] as const;

export const isSignInReady = () => SETTINGS.every((name) => process.env[name]);

const readProvider = (name: 'GITHUB' | 'GOOGLE') => ({
  clientId: process.env[`${name}_CLIENT_ID`]!,
  clientSecret: process.env[`${name}_CLIENT_SECRET`],
});

const createAuth = () =>
  betterAuth({
    baseURL: process.env.BETTER_AUTH_URL,
    secret: process.env.BETTER_AUTH_SECRET,
    database: drizzleAdapter(connectDatabase(), { provider: 'pg', schema, transaction: true }),
    socialProviders: { github: readProvider('GITHUB'), google: readProvider('GOOGLE') },
    account: { encryptOAuthTokens: true },
    user: {
      // An unverified address could hold the account its real owner needs.
      validateUserInfo: ({ user, source }) =>
        source.action === 'sign-in' || user.emailVerified ? undefined : { error: 'email_not_verified' },
      deleteUser: { enabled: true, beforeDelete: ({ id }) => clearPerson(id) },
    },
    onAPIError: { errorURL: '/' },
  });

let auth: ReturnType<typeof createAuth> | undefined;

export const getAuth = () => (auth ??= createAuth());

export async function readPerson({ headers }: Request, visitorId: string): Promise<Person> {
  // Refreshing here would extend the session but never its cookie.
  const query = { disableRefresh: true };
  const session = isSignInReady() ? await getAuth().api.getSession({ headers, query }) : null;
  return session
    ? { plan: 'free', id: session.user.id, since: session.user.createdAt }
    : { plan: 'guest', id: visitorId };
}
