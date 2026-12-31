import type { Access, ConnectorId } from './catalog';

const TIMEOUT_MS = 30_000;

export interface Connection {
  connector: ConnectorId;
  access: Access;
  accountName?: string;
  state: 'working' | 'ended' | 'unused';
  endsAt: string;
}

export interface Repositories {
  count: number;
  changeUrl: string;
}

async function call(accountId: string, path: string, method = 'GET', body?: object): Promise<Response> {
  const response = await fetch(`/api/connectors${path}`, {
    method,
    headers: { 'x-thinkix-account': accountId },
    body: body && JSON.stringify(body),
    cache: 'no-store',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`Connectors answered ${response.status}.`);
  return response;
}

export async function listConnections(accountId: string): Promise<Connection[]> {
  const { connections }: { connections: Connection[] } = await (await call(accountId, '')).json();
  return connections;
}

export async function readRepositories(accountId: string, id: ConnectorId): Promise<Repositories> {
  return (await call(accountId, `/${id}`)).json();
}

export async function goToLogin(accountId: string, id: ConnectorId, access: Access): Promise<void> {
  const room = new URLSearchParams(location.search).get('room') ?? undefined;
  const response = await call(accountId, `/${id}/login`, 'POST', { access, path: '/connectors', room });
  const { url }: { url: string } = await response.json();
  location.assign(url);
}

export const disconnect = (accountId: string, id: ConnectorId) => call(accountId, `/${id}`, 'DELETE');
