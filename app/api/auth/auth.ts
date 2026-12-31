import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { eq } from 'drizzle-orm';
import { clearPerson, type Person, type SignedIn } from '../allowance';
import { disconnectAll } from '../connectors/store';
import * as schema from '../db/auth-schema';
import { connectDatabase } from '../db/client';
import { hideValues } from '../db/hide-values';
import { once } from '../once';
import { cancelSubscriptions, findPro } from '../plan';
import { shareWithBareAddress } from './address';
import { createAgentLogin } from './agent-login';

type Account = Pick<typeof schema.user.$inferSelect, 'id' | 'name' | 'createdAt'>;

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

const dropTokens = { before: async () => ({ data: { accessToken: null, refreshToken: null, idToken: null } }) };

// Clearing again afterwards catches a request that began mid-delete.
const clearUsage = ({ id }: { id: string }) => clearPerson(id);

async function endAccount(person: { id: string }): Promise<void> {
  await cancelSubscriptions(person.id);
  await disconnectAll(person.id);
  await clearUsage(person);
}

export const getAuth = once(() =>
  betterAuth({
    ...shareWithBareAddress(),
    baseURL: process.env.BETTER_AUTH_URL,
    secret: process.env.BETTER_AUTH_SECRET,
    database: drizzleAdapter(connectDatabase(), { provider: 'pg', schema, transaction: true }),
    socialProviders: { github: readProvider('GITHUB'), google: readProvider('GOOGLE') },
    account: { accountLinking: { allowDifferentEmails: true } },
    databaseHooks: { account: { create: dropTokens, update: dropTokens } },
    user: {
      // An unverified address could hold the account its real owner needs.
      validateUserInfo: ({ user, source }) =>
        source.action === 'sign-in' || user.emailVerified ? undefined : { error: 'email_not_verified' },
      deleteUser: { enabled: true, beforeDelete: endAccount, afterDelete: clearUsage },
    },
    plugins: createAgentLogin(),
    disabledPaths: ['/token'],
    rateLimit: { customRules: { '/sign-in/social': { window: 10, max: 30 } } },
    onAPIError: { errorURL: '/', throw: true },
    logger: { log: (level, ...details) => console[level]('[auth]', ...details.map(hideValues)) },
  }),
);

async function toPerson({ id: userId, name, createdAt }: Account): Promise<SignedIn> {
  const pro = await findPro(userId);
  return pro
    ? { plan: 'pro', id: pro.payer, userId, since: pro.since, paidUntil: pro.paidUntil, name }
    : { plan: 'free', id: userId, userId, since: createdAt };
}

export async function readPerson({ headers }: Request, visitorId: string): Promise<Person> {
  // Refreshing here would extend the session but never its cookie.
  const query = { disableRefresh: true };
  const session = isSignInReady() ? await getAuth().api.getSession({ headers, query }) : null;
  if (!session) return { plan: 'guest', id: visitorId };

  return toPerson(session.user);
}

export async function findPerson(userId: string): Promise<SignedIn | undefined> {
  const [account] = await connectDatabase().select().from(schema.user).where(eq(schema.user.id, userId));
  return account && toPerson(account);
}
