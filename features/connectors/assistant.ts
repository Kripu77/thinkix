import type { UseConnectorInput, UseConnectorOutput } from '@thinkix/ai';
import type { ConnectedApp, ConnectorSource } from '@thinkix/board-tools/folders/connectors';
import posthog from 'posthog-js';
import { createElement } from 'react';
import { useAccountStore } from '@/features/account/account-store';
import type { Ask } from '@/features/agent/waiting-cards';
import { ADDRESSES } from './addresses';
import { CATALOG, type Connector, type ConnectorId, type ConnectorTool } from './catalog';
import { describeForAssistant, loadConnections, useConnectionStore } from './connection-store';
import { callTool, ConnectorRefusal, readToolInput, type CallResult } from './connector-api';
import type { WriteAnswer } from './components/ConnectorCards';
import { tryChange } from './connector-store';

const NOT_CONNECTED = ['not-found', 'signed-out'];

const PROBLEMS: Record<string, string> = {
  'too-many': 'That is 60 uses in 10 minutes, which is the most allowed. Wait up to 10 minutes.',
  'app-down': 'The app did not answer in time, or could not be reached. Try once more, or ask for less.',
};

const NEEDS = {
  connect: 'is not connected',
  'connect-again': 'needs connecting again',
  write: 'is set to read only',
};

const MAY_HAVE_HAPPENED =
  'The app did not answer, so it may or may not have happened. Look in the app before you decide. Do not simply send it again.';

const NOT_ASKED: UseConnectorOutput = {
  isError: true,
  text: '[error] The card that asks the person did not load. They were not asked, and nothing was sent.',
};
const SAID_NO: UseConnectorOutput = {
  answer: 'no',
  text: 'The person said no, so nothing was sent. Do not try again unless they ask.',
};
const NOT_HERE: UseConnectorOutput = {
  answer: 'not-here',
  text: 'The person does not want this app used on this shared board now. Nothing was read or sent. Do not try again unless they ask.',
};

function readAccountId(): string | undefined {
  const { session } = useAccountStore.getState();
  return session.status === 'signed-in' ? session.id : undefined;
}

function describeNeed({ name }: Connector, needs: NonNullable<UseConnectorOutput['needs']>): UseConnectorOutput {
  const state = NEEDS[needs];
  return { needs, isError: true, text: `[error] ${name} ${state}. The chat shows a button for it. Say so in a few words and stop.` };
}

function readNeed(error: unknown): UseConnectorOutput['needs'] {
  if (!(error instanceof ConnectorRefusal) || !error.reason) return undefined;
  if (error.reason === 'needs-login') return 'connect-again';
  if (error.reason === 'read-only') return 'write';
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
    return { id, name, addresses: ADDRESSES[id].unsent, tools, status: connection ? describeForAssistant(connection) : 'not connected' };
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
      if (needs) throw new Error(`${app.name} ${NEEDS[needs]}`);
      throw new Error(describeProblem(error));
    });
  },
});

const loadCards = () => import('./components/ConnectorLine').catch(() => undefined);

const sharedAnswers = new Map<string, Promise<boolean | undefined>>();

function askToShare(app: Connector, place: string, ask: Ask, { ShareCard }: Cards): Promise<boolean | undefined> {
  const answer = ask<boolean>((onAnswer) => createElement(ShareCard, { app, onAnswer }));
  sharedAnswers.set(place, answer);
  void answer.then((isAgreed) => !isAgreed && sharedAnswers.delete(place));
  return answer;
}

type Cards = NonNullable<Awaited<ReturnType<typeof loadCards>>>;

interface CallOptions {
  chatId: string;
  ready: ConnectorId[];
  signal: AbortSignal;
  ask: Ask;
}

interface Use {
  app: Connector;
  tool: ConnectorTool;
  input: Record<string, unknown>;
  accountId: string;
}

const describeResult = ({ outcome, text }: CallResult): UseConnectorOutput =>
  outcome === 'worked' ? { text } : { isError: true, text: `[error] ${text}` };

async function askAndSend({ app, tool, input, accountId }: Use, { chatId, signal, ask }: CallOptions): Promise<UseConnectorOutput> {
  const send = async (say: { isAgreed: boolean; isCheck?: boolean }) => {
    const result = await callTool(accountId, app.id, { tool: tool.name, input, ...say }, signal);
    const { outcome } = result;
    if (outcome === 'worked' || outcome === 'failed') {
      posthog.capture('connector_used', { app: app.id, access: tool.access, outcome });
    }
    return result;
  };

  const room = new URLSearchParams(location.search).get('room');
  const place = [accountId, chatId, room, app.id].join(' ');
  const asked = sharedAnswers.get(place);
  if (asked && !(await asked)) return NOT_HERE;
  if (room && !asked) {
    const check = await send({ isAgreed: false, isCheck: true });
    if (check.outcome !== 'ask') return describeResult(check);
    const cards = await loadCards();
    if (!cards) return NOT_ASKED;
    if (!(await askToShare(app, place, ask, cards))) return NOT_HERE;
  }

  const first = await send({ isAgreed: false });
  if (first.outcome !== 'ask' || tool.access !== 'write') return describeResult(first);
  const cards = await loadCards();
  if (!cards) return NOT_ASKED;
  const answer = await ask<WriteAnswer>((onAnswer) => createElement(cards.WriteCard, { app, tool, input, onAnswer }));
  if (!answer || answer === 'no') return SAID_NO;
  const isAlways = answer === 'always' && (await tryChange(accountId, app.id, { tool: tool.name, isAlwaysAllowed: true }));
  const output = describeResult(await send({ isAgreed: true }));
  return isAlways ? { ...output, answer: 'always' } : output;
}

export async function callConnector(
  { tool: reference, input }: UseConnectorInput,
  options: CallOptions,
): Promise<UseConnectorOutput> {
  const { ready, signal } = options;
  const [id, ...path] = reference.split('/');
  const app = CATALOG.find((connector) => connector.id === id && ready.includes(connector.id));
  const tool = app?.tools.find(({ name }) => name === path.join('/'));
  if (!app || !tool) {
    const place = app ? `connectors/${app.id}` : 'connectors';
    return { isError: true, text: `[error] ${reference}: no such tool. Use ls ${place} to see what there is.` };
  }

  const accountId = readAccountId();
  if (!accountId) return describeNeed(app, 'connect');
  try {
    return await askAndSend({ app, tool, input: input ?? {}, accountId }, options);
  } catch (error) {
    signal.throwIfAborted();
    const needs = readNeed(error);
    if (!needs) {
      posthog.capture('connector_used', { app: app.id, access: tool.access, outcome: 'failed' });
      const isUnsure = tool.access === 'write' && !(error instanceof ConnectorRefusal && error.reason === 'too-many');
      return { isError: true, text: `[error] ${isUnsure ? MAY_HAVE_HAPPENED : describeProblem(error)}` };
    }
    await loadConnections(accountId);
    return describeNeed(app, needs);
  }
}
