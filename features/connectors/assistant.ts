import type { UseConnectorInput, UseConnectorOutput } from '@thinkix/ai';
import type { ConnectedApp, ConnectorSource } from '@thinkix/board-tools/folders/connectors';
import posthog from 'posthog-js';
import { useAccountStore } from '@/features/account/account-store';
import { CATALOG, type Connector, type ConnectorId } from './catalog';
import { describeForAssistant, loadConnections, useConnectionStore } from './connection-store';
import { callTool, ConnectorRefusal, readToolInput } from './connector-api';

const NOT_CONNECTED = ['not-found', 'signed-out'];

const PROBLEMS: Record<string, string> = {
  'too-many': 'That is 60 uses in 10 minutes, which is the most allowed. Wait up to 10 minutes.',
  'app-down': 'The app did not answer in time, or could not be reached. Try once more, or ask for less.',
};

function readAccountId(): string | undefined {
  const { session } = useAccountStore.getState();
  return session.status === 'signed-in' ? session.id : undefined;
}

function describeNeed({ name }: Connector, needs: NonNullable<UseConnectorOutput['needs']>): UseConnectorOutput {
  const state = needs === 'connect' ? 'is not connected' : 'needs connecting again';
  return { needs, isError: true, text: `[error] ${name} ${state}. The chat shows a button for it. Say so in a few words and stop.` };
}

function readNeed(error: unknown): UseConnectorOutput['needs'] {
  if (!(error instanceof ConnectorRefusal) || !error.reason) return undefined;
  if (error.reason === 'needs-login') return 'connect-again';
  return NOT_CONNECTED.includes(error.reason) ? 'connect' : undefined;
}

const describeProblem = (error: unknown) =>
  (error instanceof ConnectorRefusal && PROBLEMS[error.reason ?? '']) || 'That did not work. Try once more.';

async function listApps(ready: ConnectorId[]): Promise<ConnectedApp[]> {
  const accountId = readAccountId();
  if (accountId && !useConnectionStore.getState().connections) await loadConnections(accountId);
  const { connections, hasFailed } = useConnectionStore.getState();
  if (accountId && hasFailed && !connections) throw new Error('The connected apps did not load. Try again later');
  return CATALOG.filter(({ id }) => ready.includes(id)).map(({ id, name, tools }) => {
    const connection = accountId && connections?.find(({ connector }) => connector === id);
    return { id, name, tools, status: connection ? describeForAssistant(connection) : 'not connected' };
  });
}

export const createConnectorSource = (ready: ConnectorId[]): ConnectorSource => ({
  list: () => listApps(ready),
  async readInput(id, tool) {
    const app = CATALOG.find((connector) => connector.id === id)!;
    const accountId = readAccountId();
    if (!accountId) throw new Error(`${app.name} is not connected`);
    return readToolInput(accountId, app.id, tool).catch((error) => {
      const needs = readNeed(error);
      if (needs) throw new Error(`${app.name} ${needs === 'connect' ? 'is not connected' : 'needs connecting again'}`);
      throw new Error(describeProblem(error));
    });
  },
});

export async function callConnector(
  { tool: reference, input }: UseConnectorInput,
  ready: ConnectorId[],
  signal: AbortSignal,
): Promise<UseConnectorOutput> {
  const [id, ...path] = reference.split('/');
  const app = CATALOG.find((connector) => connector.id === id && ready.includes(connector.id));
  const tool = app?.tools.find(({ name }) => name === path.join('/'));
  if (!app || !tool) {
    const place = app ? `connectors/${app.id}` : 'connectors';
    return { isError: true, text: `[error] ${reference}: no such tool. Use ls ${place} to see what there is.` };
  }

  const accountId = readAccountId();
  if (!accountId) return describeNeed(app, 'connect');

  const count = (outcome: 'worked' | 'failed') =>
    posthog.capture('connector_used', { app: app.id, access: tool.access, outcome });
  try {
    const { outcome, text } = await callTool(accountId, app.id, { tool: tool.name, input: input ?? {} }, signal);
    if (outcome !== 'wrong-inputs') count(outcome);
    return outcome === 'worked' ? { text } : { isError: true, text: `[error] ${text}` };
  } catch (error) {
    signal.throwIfAborted();
    const needs = readNeed(error);
    if (!needs) {
      count('failed');
      return { isError: true, text: `[error] ${describeProblem(error)}` };
    }
    await loadConnections(accountId);
    return describeNeed(app, needs);
  }
}
