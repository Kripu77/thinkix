import { readAgentRequest } from '@/features/account/agent-request';

const EDIT_SCOPE = 'boards:edit';
const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]'];

export interface AgentRequest {
  signed: string;
  clientId: string;
  scopes: string[];
  canAskToEdit: boolean;
  idSite?: string;
  returnsTo: string;
  isLocal: boolean;
}

export function describeRequest(search: string): AgentRequest | undefined {
  const signed = readAgentRequest(search);
  const params = new URLSearchParams(signed);
  const [clientId, address] = [params.get('client_id'), params.get('redirect_uri')];
  if (!signed || !clientId || !address || !URL.canParse(address)) return undefined;

  const { host, hostname, protocol } = new URL(address);
  const scopes = params.get('scope')?.split(' ') ?? [];
  return {
    signed,
    clientId,
    scopes,
    canAskToEdit: scopes.includes(EDIT_SCOPE),
    idSite: URL.canParse(clientId) ? new URL(clientId).host : undefined,
    returnsTo: host || protocol.replace(':', ''),
    isLocal: LOCAL_HOSTS.includes(hostname),
  };
}

export async function readAppName(clientId: string): Promise<string> {
  const response = await fetch(`/api/auth/oauth2/public-client?${new URLSearchParams({ client_id: clientId })}`);
  if (!response.ok) throw new Error('The agent could not be read.');
  const { client_name: name }: { client_name?: string } = await response.json();
  return name?.trim() || 'An agent';
}

export type Answer = 'read' | 'edit' | 'refuse';

export async function sendAnswer({ signed, scopes }: AgentRequest, answer: Answer): Promise<string> {
  const granted = answer === 'read' ? scopes.filter((scope) => scope !== EDIT_SCOPE) : scopes;
  const response = await fetch('/api/auth/oauth2/consent', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ accept: answer !== 'refuse', scope: granted.join(' '), oauth_query: signed }),
  });
  if (!response.ok) throw new Error('The answer was not taken.');
  const { url }: { url: string } = await response.json();
  return url;
}
