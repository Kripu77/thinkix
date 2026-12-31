import { findConnector } from '../../../features/connectors/catalog';
import { Refusal } from '../refusal';
import type { ConnectorApp } from './apps';

const SETTINGS = ['CONNECTOR_GITHUB_ID', 'CONNECTOR_GITHUB_SECRET', 'CONNECTOR_GITHUB_SLUG'] as const;
const LOGIN_HOST = 'https://github.com/login/oauth';
const SERVER_URL = 'https://api.githubcopilot.com/mcp';
const TOOL_NAMES = findConnector('github')!.tools.map(({ name }) => name).join(',');
const TIMEOUT_MS = 8000;

const readClient = () => ({
  client_id: process.env.CONNECTOR_GITHUB_ID!,
  client_secret: process.env.CONNECTOR_GITHUB_SECRET,
  issuer: LOGIN_HOST,
});

const call = (path: string, authorization: string, init: RequestInit = {}) =>
  fetch(`https://api.github.com${path}`, {
    ...init,
    headers: { Authorization: authorization, Accept: 'application/vnd.github+json', 'User-Agent': 'Thinkix' },
    redirect: 'error',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });

async function read<Answer>(path: string, key: string): Promise<Answer> {
  const response = await call(path, `Bearer ${key}`);
  if (!response.ok) throw new Refusal('app-down');
  return response.json();
}

async function listChosen(key: string): Promise<{ count: number; first?: string }> {
  const { installations } = await read<{ installations: { id: number }[] }>('/user/installations?per_page=100', key);
  const answers = await Promise.all(
    installations.map(({ id }) =>
      read<{ total_count: number; repositories: { name: string }[] }>(`/user/installations/${id}/repositories?per_page=1`, key),
    ),
  );
  return {
    count: answers.reduce((total, { total_count }) => total + total_count, 0),
    first: answers.flatMap(({ repositories }) => repositories)[0]?.name,
  };
}

export const GITHUB: ConnectorApp = {
  serverUrl: SERVER_URL,
  toolServer: (access) => ({
    url: access === 'write' ? SERVER_URL : `${SERVER_URL}/readonly`,
    headers: { 'X-MCP-Readonly': String(access === 'read'), 'X-MCP-Tools': TOOL_NAMES },
  }),
  loginHost: LOGIN_HOST,
  isReady: () => SETTINGS.every((name) => process.env[name]),
  readClient,
  readAccountName: async (key) => (await read<{ login: string }>('/user', key)).login,
  readRepositories: async (key) => ({
    ...(await listChosen(key)),
    changeUrl: `https://github.com/apps/${process.env.CONNECTOR_GITHUB_SLUG}/installations/new`,
  }),
  endLogin: async ({ access_token }) => {
    const { client_id, client_secret } = readClient();
    const authorization = `Basic ${btoa(`${client_id}:${client_secret}`)}`;
    const body = JSON.stringify({ access_token });
    const response = await call(`/applications/${client_id}/grant`, authorization, { method: 'DELETE', body });
    if (!response.ok) throw new Error(`GitHub answered ${response.status}.`);
  },
};
