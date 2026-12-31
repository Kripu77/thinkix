import { randomUUID } from 'node:crypto';
import {
  auth,
  type OAuthAuthorizationServerInformation,
  type OAuthClientProvider,
  type OAuthTokens,
} from '@ai-sdk/mcp';
import type { Access } from '../../../features/connectors/catalog';
import type { ConnectorApp } from './apps';

const TIMEOUT_MS = 8000;

export interface LoginNotes {
  state: string;
  verifier: string;
  server: OAuthAuthorizationServerInformation;
}

export type Refreshed = { state: 'working'; tokens: OAuthTokens } | { state: 'ended' | 'down' };

export const readRedirectUrl = () => new URL('/api/connectors/callback', process.env.BETTER_AUTH_URL).href;

function limitFetch(): typeof fetch {
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  return async (input, init) => {
    const response = await fetch(input, { ...init, redirect: 'error', signal });
    const { error = '', error_description: reason } = (await response.clone().json().catch(() => null)) ?? {};
    // GitHub and Atlassian name a dead login in their own ways.
    const isDead = String(error).startsWith('bad_') || /refresh_token is invalid/.test(reason);
    if (isDead) return Response.json({ error: 'invalid_grant' }, { status: 400 });
    return response.ok && error ? Response.json({ error }, { status: 400 }) : response;
  };
}

const describe = (app: ConnectorApp): OAuthClientProvider => ({
  redirectUrl: readRedirectUrl(),
  clientMetadata: { redirect_uris: [readRedirectUrl()] },
  clientInformation: app.readClient,
  tokens: () => undefined,
  saveTokens: () => {},
  redirectToAuthorization: () => {},
  saveCodeVerifier: () => {},
  codeVerifier: () => '',
  saveAuthorizationServerInformation: () => {},
  validateAuthorizationServerURL: async (_, url) => {
    if (String(url) !== app.loginHost) throw new Error('The login host is not the one we know.');
  },
});

export async function startLogin(app: ConnectorApp, access: Access): Promise<{ url: string; notes: LoginNotes }> {
  const state = randomUUID();
  const address = Promise.withResolvers<URL>();
  const verifier = Promise.withResolvers<string>();
  const server = Promise.withResolvers<OAuthAuthorizationServerInformation>();
  const provider: OAuthClientProvider = {
    ...describe(app),
    state: () => state,
    redirectToAuthorization: address.resolve,
    saveCodeVerifier: verifier.resolve,
    saveAuthorizationServerInformation: server.resolve,
  };
  await auth(provider, { serverUrl: app.serverUrl, scope: app.readScope?.(access), fetchFn: limitFetch() });
  const notes = { state, verifier: await verifier.promise, server: await server.promise };
  return { url: (await address.promise).href, notes };
}

export async function finishLogin(app: ConnectorApp, notes: LoginNotes, answer: URLSearchParams): Promise<OAuthTokens> {
  const code = answer.get('code');
  const issuer = answer.get('iss') ?? (app.mayOmitIssuer ? app.loginHost : undefined);
  // The SDK accepts an answer that leaves out its issuer.
  if (!code || issuer !== app.loginHost) throw new Error('The answer is not from the login we know.');
  const tokens = Promise.withResolvers<OAuthTokens>();
  const provider: OAuthClientProvider = {
    ...describe(app),
    storedState: () => notes.state,
    codeVerifier: () => notes.verifier,
    authorizationServerInformation: () => notes.server,
    saveTokens: tokens.resolve,
  };
  await auth(provider, {
    serverUrl: app.serverUrl,
    authorizationCode: code,
    callbackState: answer.get('state') ?? '',
    callbackIssuer: issuer,
    fetchFn: limitFetch(),
  });
  return tokens.promise;
}

export async function refreshLogin(app: ConnectorApp, tokens: OAuthTokens): Promise<Refreshed> {
  if (!tokens.refresh_token) return { state: 'ended' };
  const outcomes: Refreshed[] = [];
  const provider: OAuthClientProvider = {
    ...describe(app),
    tokens: () => (outcomes.length === 0 ? tokens : undefined),
    saveTokens: (fresh) => void outcomes.push({ state: 'working', tokens: { ...tokens, ...fresh } }),
    invalidateCredentials: () => void outcomes.push({ state: 'ended' }),
  };
  await auth(provider, { serverUrl: app.serverUrl, fetchFn: limitFetch() }).catch(() => {});
  return outcomes[0] ?? { state: 'down' };
}
