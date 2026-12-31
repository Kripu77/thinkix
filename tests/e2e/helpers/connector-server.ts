import type { Page } from '@playwright/test';
import type { Connection } from '@/features/connectors/connector-api';

const DAY_MS = 86_400_000;

export const inDays = (days: number) => new Date(Date.now() + days * DAY_MS).toISOString();

export const GITHUB: Connection = {
  connector: 'github',
  access: 'read',
  accountName: 'Kripu77',
  state: 'working',
  alwaysAllowed: [],
  endsAt: inDays(14),
};

export async function signIn(page: Page, connections: Connection[] = [], repositories = 2) {
  const server = {
    connections,
    repositories,
    hasFailed: false,
    answer: { outcome: 'worked', text: '{"url":"https://github.com/Kripu77/thinkix/issues/84"}' } as object,
    sent: [] as string[],
    written: [] as unknown[],
  };
  const answerCall = ({ tool, input, isAgreed, isCheck }: { tool: string; input: object; isAgreed: boolean; isCheck?: boolean }) => {
    const isWrite = tool === 'issue_write';
    const isAlways = server.connections[0]?.alwaysAllowed.includes(tool);
    if (isCheck || (isWrite && !isAgreed && !isAlways)) return { outcome: 'ask', text: '' };
    if (isWrite) server.written.push(input);
    return server.answer;
  };
  await page.route('**/api/auth/get-session', (route) =>
    route.fulfill({ json: { user: { id: 'sam', name: 'Sam', email: 'sam@example.com' } } }),
  );
  await page.route('**/api/account', (route) => route.fulfill({ json: { hasGitHub: true, isSupporter: false } }));
  await page.route(/\/api\/connectors(\/|$)/, (route) => {
    const { pathname } = new URL(route.request().url());
    const method = route.request().method();
    server.sent.push(`${method} ${pathname}`);
    if (server.hasFailed) return route.fulfill({ status: 503, json: { reason: 'busy' } });
    if (pathname.endsWith('/call')) {
      const status = 'reason' in server.answer ? 409 : 200;
      return route.fulfill({ status, json: status === 409 ? server.answer : answerCall(route.request().postDataJSON()) });
    }
    if (method === 'PATCH') {
      const { access, tool, isAlwaysAllowed } = route.request().postDataJSON();
      const [old] = server.connections;
      const changed = access ? { ...old, access, alwaysAllowed: [] } : { ...old, alwaysAllowed: isAlwaysAllowed ? [tool] : [] };
      server.connections = [changed];
      return route.fulfill({ json: changed });
    }
    if (method === 'DELETE') {
      server.connections = [];
      return route.fulfill({ status: 204 });
    }
    if (method === 'POST') {
      const { path } = route.request().postDataJSON();
      return route.fulfill({ json: { url: `${path}?cancelled=github` } });
    }
    if (pathname === '/api/connectors') return route.fulfill({ json: { connections: server.connections } });
    return route.fulfill({ json: { count: server.repositories, first: 'thinkix', changeUrl: 'https://github.com/apps/thinkix' } });
  });
  return server;
}
