import type { Access } from '../../../features/connectors/catalog';
import { openServer, readText, type AppServer } from './app-server';
import type { ConnectorApp } from './apps';

const TIMEOUT_MS = 8000;

interface HostedApp {
  host: string;
  localId: string;
  toolServer: (access: Access) => AppServer;
  readScope?: (access: Access) => string;
  whoTool: string;
  readName: (text: string) => string | undefined;
}

function readClientId(localId: string): string | undefined {
  const site = process.env.BETTER_AUTH_URL ?? '';
  // The app fetches this address, so it can't be one on this computer.
  const hosted = site.startsWith('https://') ? new URL('/api/connectors/client', site).href : undefined;
  return process.env[localId] || hosted;
}

function createHostedApp({ host, localId, toolServer, readScope, whoTool, readName }: HostedApp): ConnectorApp {
  const readClient = () => ({ client_id: readClientId(localId)!, issuer: host });
  return {
    serverUrl: `${host}/mcp`,
    toolServer,
    readScope,
    loginHost: host,
    isReady: () => Boolean(readClientId(localId)),
    readClient,
    readAccountName: (key) =>
      openServer(toolServer('read'), key, AbortSignal.timeout(TIMEOUT_MS), async (client) =>
        readName(readText(await client.callTool({ name: whoTool }))),
      ),
    endLogin: async ({ refresh_token, access_token }) => {
      const { client_id } = readClient();
      const response = await fetch(`${host}/token`, {
        method: 'POST',
        body: new URLSearchParams({ token: refresh_token ?? access_token, client_id }),
        redirect: 'error',
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!response.ok) throw new Error(`The app answered ${response.status}.`);
    },
  };
}

export const LINEAR = createHostedApp({
  host: 'https://mcp.linear.app',
  localId: 'CONNECTOR_LINEAR_LOCAL_ID',
  toolServer: (access) => ({ url: `https://mcp.linear.app/mcp${access === 'read' ? '/readonly' : ''}` }),
  readScope: (access) => (access === 'write' ? 'read write' : 'read'),
  whoTool: 'GetCurrentUser',
  readName: (text) => /^\s*name: "?(.+?)"?$/m.exec(text)?.[1],
});

export const NOTION = createHostedApp({
  host: 'https://mcp.notion.com',
  localId: 'CONNECTOR_NOTION_LOCAL_ID',
  toolServer: () => ({ url: 'https://mcp.notion.com/mcp' }),
  whoTool: 'notion-get-self',
  readName: (text) => JSON.parse(text).workspace?.name,
});
