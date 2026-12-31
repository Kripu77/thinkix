import { findConnector } from '../../../features/connectors/catalog';
import { openServer, readText, type AppServer } from './app-server';
import type { ConnectorApp } from './apps';

const TIMEOUT_MS = 8000;

type HostedApp = Omit<ConnectorApp, 'isReady' | 'readClient' | 'endLogin'> & { localId: string; endLoginUrl: string };

function readClientId(localId: string): string | undefined {
  const site = process.env.BETTER_AUTH_URL ?? '';
  // The app fetches this address, so it can't be one on this computer.
  const hosted = site.startsWith('https://') ? new URL('/api/connectors/client', site).href : undefined;
  return process.env[localId] || hosted;
}

const readNameWith = (server: AppServer, tool: string, find: (text: string) => string | undefined) => (key: string) =>
  openServer(server, key, AbortSignal.timeout(TIMEOUT_MS), async (client) =>
    find(readText(await client.callTool({ name: tool }))),
  );

function createHostedApp({ localId, endLoginUrl, ...app }: HostedApp): ConnectorApp {
  const readClient = () => ({ client_id: readClientId(localId)!, issuer: app.loginHost });
  return {
    ...app,
    isReady: () => Boolean(readClientId(localId)),
    readClient,
    endLogin: async ({ refresh_token, access_token }) => {
      const { client_id } = readClient();
      const response = await fetch(endLoginUrl, {
        method: 'POST',
        body: new URLSearchParams({ token: refresh_token ?? access_token, client_id }),
        redirect: 'error',
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!response.ok) throw new Error(`The app answered ${response.status}.`);
    },
  };
}

const LINEAR_READ = { url: 'https://mcp.linear.app/mcp/readonly' };

export const LINEAR = createHostedApp({
  serverUrl: 'https://mcp.linear.app/mcp',
  loginHost: 'https://mcp.linear.app',
  endLoginUrl: 'https://mcp.linear.app/token',
  localId: 'CONNECTOR_LINEAR_LOCAL_ID',
  toolServer: (access) => (access === 'read' ? LINEAR_READ : { url: 'https://mcp.linear.app/mcp' }),
  readScope: (access) => (access === 'write' ? 'read write' : 'read'),
  readAccountName: readNameWith(LINEAR_READ, 'GetCurrentUser', (text) => /^\s*name: "?(.+?)"?$/m.exec(text)?.[1]),
});

const NOTION_SERVER = { url: 'https://mcp.notion.com/mcp' };

export const NOTION = createHostedApp({
  serverUrl: NOTION_SERVER.url,
  loginHost: 'https://mcp.notion.com',
  endLoginUrl: 'https://mcp.notion.com/token',
  localId: 'CONNECTOR_NOTION_LOCAL_ID',
  toolServer: () => NOTION_SERVER,
  readAccountName: readNameWith(NOTION_SERVER, 'notion-get-self', (text) => JSON.parse(text).workspace?.name),
});

const createAtlassianApp = (product: 'jira' | 'confluence') =>
  createHostedApp({
    serverUrl: 'https://mcp.atlassian.com/v2/mcp',
    loginHost: 'https://auth.atlassian.com/VCeDsk8ZHncYF1g234fKtc4lNipbBhu3',
    endLoginUrl: 'https://auth.atlassian.com/oauth/revoke',
    localId: 'CONNECTOR_ATLASSIAN_LOCAL_ID',
    mayOmitIssuer: true,
    toolServer: () => ({ url: 'https://mcp.atlassian.com/v2/mcp' }),
    readScope: () => `offline_access read:me read:account read:${product}:agent-interface search:${product}:agent-interface`,
  });

export const JIRA = createAtlassianApp('jira');
export const CONFLUENCE = createAtlassianApp('confluence');

export const GRANOLA = createHostedApp({
  serverUrl: 'https://mcp.granola.ai/mcp',
  loginHost: 'https://mcp-auth.granola.ai',
  endLoginUrl: 'https://mcp-auth.granola.ai/oauth2/revoke',
  localId: 'CONNECTOR_GRANOLA_LOCAL_ID',
  toolServer: () => ({ url: 'https://mcp.granola.ai/mcp' }),
  readScope: () => 'offline_access',
});

const POSTHOG_TOOLS = findConnector('posthog')!.tools.map(({ name }) => name).join(',');

export const POSTHOG = createHostedApp({
  serverUrl: 'https://mcp.posthog.com/mcp',
  loginHost: 'https://oauth.posthog.com',
  endLoginUrl: 'https://oauth.posthog.com/oauth/revoke/',
  localId: 'CONNECTOR_POSTHOG_LOCAL_ID',
  mayOmitIssuer: true,
  toolServer: () => ({ url: `https://mcp.posthog.com/mcp?mode=tools&readonly=true&tools=${POSTHOG_TOOLS}` }),
  readScope: () => 'insight:read dashboard:read query:read project:read user:read',
});
