import type { Access, ConnectorId } from './catalog';

const TIMEOUT_MS = 45_000;

export interface Connection {
  connector: ConnectorId;
  access: Access;
  accountName?: string;
  state: 'working' | 'ended' | 'unused';
  alwaysAllowed: string[];
  endsAt: string;
}

export interface Repositories {
  count: number;
  first?: string;
  changeUrl: string;
}

export class ConnectorRefusal extends Error {
  constructor(readonly reason?: string) {
    super(`Connectors refused: ${reason}.`);
  }
}

export interface CallResult {
  outcome: 'worked' | 'failed' | 'wrong-inputs' | 'ask';
  text: string;
}

async function call(
  accountId: string,
  path: string,
  method = 'GET',
  body?: object,
  stop?: AbortSignal,
): Promise<Response> {
  const limit = AbortSignal.timeout(TIMEOUT_MS);
  const response = await fetch(`/api/connectors${path}`, {
    method,
    headers: { 'x-thinkix-account': accountId },
    body: body && JSON.stringify(body),
    cache: 'no-store',
    signal: stop ? AbortSignal.any([limit, stop]) : limit,
  });
  if (!response.ok) {
    const { reason }: { reason?: string } = await response.json().catch(() => ({}));
    throw new ConnectorRefusal(reason);
  }
  return response;
}

export async function listConnections(accountId: string): Promise<Connection[]> {
  const { connections }: { connections: Connection[] } = await (await call(accountId, '')).json();
  return connections;
}

export async function readRepositories(accountId: string, id: ConnectorId): Promise<Repositories> {
  return (await call(accountId, `/${id}`)).json();
}

export async function readToolInput(accountId: string, id: ConnectorId, tool: string): Promise<string> {
  const { input }: { input: string } = await (await call(accountId, `/${id}/tools/${tool}`)).json();
  return input;
}

export type ConnectionChange = { access: Access } | { tool: string; isAlwaysAllowed: boolean };

export async function changeConnection(
  accountId: string,
  id: ConnectorId,
  change: ConnectionChange,
): Promise<Connection> {
  return (await call(accountId, `/${id}`, 'PATCH', change)).json();
}

interface ToolUse {
  tool: string;
  input: Record<string, unknown>;
  isAgreed: boolean;
  isCheck?: boolean;
}

export async function callTool(accountId: string, id: ConnectorId, use: ToolUse, stop: AbortSignal): Promise<CallResult> {
  return (await call(accountId, `/${id}/call`, 'POST', use, stop)).json();
}

export type ReturnPath = '/' | '/connectors';

export async function goToLogin(accountId: string, id: ConnectorId, access: Access, path: ReturnPath): Promise<void> {
  const room = new URLSearchParams(location.search).get('room') ?? undefined;
  const response = await call(accountId, `/${id}/login`, 'POST', { access, path, room });
  const { url }: { url: string } = await response.json();
  location.assign(url);
}

export const disconnect = (accountId: string, id: ConnectorId) => call(accountId, `/${id}`, 'DELETE');
