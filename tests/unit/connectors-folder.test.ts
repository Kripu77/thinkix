// @vitest-environment jsdom
import { createBoard } from '@plait/core';
import { isValidElement, type ReactElement } from 'react';
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { useAccountStore } from '@/features/account/account-store';
import { createConnectors, executeRun } from '@/features/agent/tools/run-tool';
import type { Ask } from '@/features/agent/waiting-cards';
import { callConnector } from '@/features/connectors/assistant';
import type { ConnectorId } from '@/features/connectors/catalog';
import { useConnectionStore, waitForConnections } from '@/features/connectors/connection-store';
import type { Connection } from '@/features/connectors/connector-api';

const GITHUB: Connection = {
  connector: 'github',
  access: 'read',
  state: 'working',
  alwaysAllowed: [],
  endsAt: '2027-01-13T00:00:00Z',
};
const answer = vi.fn<(path: string, init?: RequestInit) => Response>();

const run = (command: string, ready: ConnectorId[] = ['github']) =>
  executeRun(command, {
    board: createBoard([], {}),
    currentBoardId: 'b',
    currentBoardName: 'Plan',
    connectors: createConnectors(ready),
  });

type Card = ReactElement<{ onAnswer: (answer: unknown) => void }>;

const press = vi.fn<(card: Card) => unknown>();
const ask: Ask = (createCard) =>
  new Promise((resolve) => {
    const card = createCard(resolve);
    if (isValidElement(card)) resolve(press(card as Card) as never);
  });

const use = (tool: string, input = {}, chatId = 'chat') =>
  callConnector({ tool, input }, { chatId, ready: ['github', 'linear'], signal: new AbortController().signal, ask });

const sent = () =>
  answer.mock.calls.map(([path, init]) => {
    const { isAgreed, isCheck } = JSON.parse(String(init?.body ?? '{}'));
    return [init?.method, path.split('/').at(-1), isAgreed && 'agreed', isCheck && 'check'].filter(Boolean).join(' ');
  });

const answerAsServer = (path: string, init?: RequestInit) => {
  if (init?.method === 'PATCH') return Response.json(GITHUB);
  const { isAgreed, isCheck, tool } = JSON.parse(String(init?.body));
  const isWaiting = isCheck || (tool === 'issue_write' && !isAgreed);
  return Response.json({ outcome: isWaiting ? 'ask' : 'worked', text: 'Issue 84' });
};

beforeEach(() => {
  history.replaceState(null, '', '/');
  press.mockReset();
  vi.stubGlobal('fetch', async (path: string, init?: RequestInit) => answer(path, init));
  answer.mockReset().mockImplementation(() => Response.json({ outcome: 'worked', text: 'Issue 84' }));
  useAccountStore.setState({ session: { status: 'signed-in', id: 'sam', name: 'Sam', email: 'sam@example.com' } });
  useConnectionStore.setState({ connections: [GITHUB], hasFailed: false });
});

describe('connectors folder', () => {
  it('lists the apps and their tools without a request', async () => {
    expect((await run('ls connectors')).text).toBe('github | read only');
    const { text, summary } = await run('cat connectors/github');
    expect(text).toContain('? may be left out. … more in cat connectors/<app>/<tool>');
    expect(text).toContain('list_issues(owner, repo, state?=OPEN|CLOSED, labels?, …)  read  List issues');
    expect(summary).toBe('Looked up what GitHub can do');
    expect((await run('grep commit connectors/')).text).toMatch(/^github\/list_commits\(.*$/);
    expect(answer).not.toHaveBeenCalled();
  });

  it('asks the server for the full input of one tool', async () => {
    answer.mockReturnValue(Response.json({ input: '{"type":"object"}' }));
    const { text, summary } = await run('cat connectors/github/list_issues');
    expect(text).toBe('{"type":"object"}');
    expect(summary).toBe('Looked up how to list issues');
    expect(answer.mock.calls[0][0]).toBe('/api/connectors/github/tools/list_issues');
  });

  it.each([
    'cat connectors/slack',
    'cat connectors/github/delete_file',
    'cat connectors/github/list_issues/more',
    'echo "hi" >> connectors/github',
    'mv connectors/github connectors/slack',
    'cp connectors/github',
  ])('refuses %s and says why', async (command) => {
    const { text, exitCode } = await run(command);
    expect(exitCode).toBe(1);
    expect(text).toMatch(/No such|use_connector/);
    expect(answer).not.toHaveBeenCalled();
  });

  it('does not exist without a source, as on the MCP server', async () => {
    expect(await run('ls connectors', [])).toMatchObject({ exitCode: 1, text: expect.stringContaining('No such folder') });
  });
});

describe('waiting for the connected apps', () => {
  const SAM = { status: 'signed-in', id: 'sam', name: 'Sam', email: 'sam@example.com' } as const;

  it.each([
    ['a guest', { status: 'guest' }, false, 0],
    ['a session that could not be read', { status: 'loading' }, false, 0],
    ['a list that failed', SAM, true, 0],
    ['a list that never comes', SAM, false, 5000],
  ] as const)('holds a question for %s no longer than it helps', async (_, session, hasFailed, longest) => {
    vi.useFakeTimers();
    onTestFinished(() => void vi.useRealTimers());
    useAccountStore.setState({ session, hasAskedForSession: false });
    useConnectionStore.setState({ connections: undefined, hasFailed });
    const start = Date.now();
    const wait = waitForConnections(new AbortController().signal);
    await vi.runAllTimersAsync();
    await wait;
    expect(Date.now() - start).toBe(longest);
  });
});

describe('use_connector', () => {
  it('never asks the server about a tool that is not on the list', async () => {
    for (const tool of ['github/delete_file', 'slack/list_issues', 'github', '../../account', 'github/list_issues/..']) {
      expect((await use(tool)).isError, tool).toBe(true);
    }
    expect(answer).not.toHaveBeenCalled();
  });

  it.each([
    ['not-found', { needs: 'connect' }],
    ['needs-login', { needs: 'connect-again' }],
    ['read-only', { needs: 'write' }],
    ['too-many', { text: expect.stringContaining('10 minutes') }],
  ])('explains %s', async (reason, expected) => {
    answer.mockImplementation((path) =>
      path.endsWith('/call') ? Response.json({ reason }, { status: 409 }) : Response.json({ connections: [] }),
    );
    expect(await use('github/list_issues')).toMatchObject({ isError: true, ...expected });
  });

  it.each([
    ['yes', ['POST call', 'POST call agreed'], { text: 'Issue 84' }],
    ['no', ['POST call'], { answer: 'no' }],
    ['always', ['POST call', 'PATCH github', 'POST call agreed'], { text: 'Issue 84', answer: 'always' }],
  ])('asks before a write, and does as told on “%s”', async (said, requests, expected) => {
    answer.mockImplementation(answerAsServer);
    press.mockReturnValue(said);
    expect(await use('github/issue_write', { title: 'Hi' })).toMatchObject(expected);
    expect(sent()).toEqual(requests);
  });

  it('never suggests repeating a write that may have gone through', async () => {
    answer.mockImplementation((path) =>
      path.endsWith('/call') ? Response.json({ reason: 'app-down' }, { status: 502 }) : Response.json({ connections: [] }),
    );
    expect(await use('github/issue_write')).toMatchObject({ isError: true, text: expect.stringContaining('may or may not have') });
  });

  it('asks once for each chat and room on a shared board, and again after a no', async () => {
    answer.mockImplementation(answerAsServer);
    history.replaceState(null, '', '/?room=one');
    press.mockReturnValueOnce(false).mockReturnValue(true);
    expect(await use('github/list_issues')).toMatchObject({ answer: 'not-here' });
    expect(sent()).toEqual(['POST call check']);

    expect(await use('github/list_issues')).toEqual({ text: 'Issue 84' });
    expect(await use('github/get_me')).toEqual({ text: 'Issue 84' });
    expect(press).toHaveBeenCalledTimes(2);
    await use('linear/ListTeams');
    expect(press).toHaveBeenCalledTimes(3);
    await use('github/get_me', {}, 'another chat');
    history.replaceState(null, '', '/?room=two');
    await use('github/get_me');
    expect(press).toHaveBeenCalledTimes(5);
  });

  it('sends nothing when the card did not load, and says the person was not asked', async () => {
    answer.mockImplementation(answerAsServer);
    vi.doMock('@/features/connectors/components/ConnectorLine', () => {
      throw new Error('offline');
    });
    expect((await use('github/issue_write')).text).toContain('They were not asked');
    vi.doUnmock('@/features/connectors/components/ConnectorLine');
    expect(sent()).toEqual(['POST call']);
  });

  it('asks a guest to connect without a request', async () => {
    useAccountStore.setState({ session: { status: 'guest' } });
    expect(await use('github/get_me')).toMatchObject({ needs: 'connect' });
    expect(answer).not.toHaveBeenCalled();
  });
});
