import type { Page } from '@playwright/test';
import type { Connection } from '@/features/connectors/connector-api';

const DAY_MS = 86_400_000;

export const inDays = (days: number) => new Date(Date.now() + days * DAY_MS).toISOString();

export const GITHUB: Connection = {
  connector: 'github',
  access: 'read',
  accountName: 'Kripu77',
  state: 'working',
  endsAt: inDays(14),
};

export async function signIn(page: Page, connections: Connection[] = [], repositories = 2) {
  const server = { connections, repositories, hasFailed: false, answer: { outcome: 'worked', text: 'Issue 84' } as object, sent: [] as string[] };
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
      return route.fulfill({ status, json: server.answer });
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
