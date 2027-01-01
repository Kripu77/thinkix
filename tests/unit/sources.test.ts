import type { UIMessage } from 'ai';
import { expect, it } from 'vitest';
import { citeSources, findSource } from '@/features/agent/sources';
import { ADDRESSES, findAppOf } from '@/features/connectors/addresses';

const PAGE = 'https://app.notion.com/p/7814191c586e4680b3f389ca30f55813';
const GITHUB = 'https://github.com/Kripu77/thinkix';
const KANBAN = 'https://en.wikipedia.org/wiki/Kanban_(development)';

const answer = (tool: string, text: string, input = {}, isError = false) => ({
  type: 'tool-use_connector',
  toolCallId: tool,
  state: 'output-available',
  input: { tool, input },
  output: { text, isError },
});

const searched = (...results: object[]) => ({
  type: 'tool-web_search',
  toolCallId: 'search',
  state: 'output-available',
  input: { query: 'tea' },
  output: { query: 'tea', count: results.length, results },
});

const REPO = { owner: 'Kripu77', repo: 'thinkix' };
const messages = [
  {
    id: '1',
    role: 'assistant',
    parts: [
      answer('notion/notion-list-pages', `{"results":[{"type":"page","url":"${PAGE}","title":"K8s \\"Architecture\\""}]}`),
      answer('notion/notion-search', 'Nothing found', { query: 'https://app.notion.com/p/made-up?told=secret' }),
      answer('linear/ListIssues', 'issues:\n -\n  id: 1b36\n  title: Fix the login\n  identifier: KRI-6\n -\n  identifier: KRI-70'),
      answer('linear/RetrieveEntities', 'url: https://linear.app/kks/issue/KRI-5/probe\nidentifier: KRI-5'),
      answer('github/list_issues', '{"issues":[{"labels":[],"number":2,"title":"Broken menu","user":{"login":"a"}}]}', REPO),
      answer('github/get_file_contents', 'words', { ...REPO, path: 'docs/a b.md' }),
      answer('github/list_commits', '{"html_url":"https://github.com/Kripu77/thinkix/commit/abc1234"}', REPO),
      answer('github/list_issues', '{"number":3,"title":"Login"},{"number":120}', REPO),
      answer('github/get_file_contents', 'see ../../evil', { ...REPO, path: 'app/(auth)/[id]/page.tsx' }),
      answer('confluence/searchConfluence', '{"url":"https://sam.atlassian.net/wiki/spaces/A/pages/12"}'),
      answer('jira/getAccessibleAtlassianResources', '[{"id":"1324a887","url":"https://sam.atlassian.net"}]'),
      answer('jira/searchJiraIssuesUsingJql', '{"issues":[{"id":"10001","key":"KAN-4","fields":{"summary":"Pay by card, as on evil.example/x, or https://menus.example/tea."}}]}'),
      searched({ title: 'How tea is made', url: 'https://tea.example/made?by=hand' }, { title: 'Kanban', url: KANBAN }, { title: 'Bad', url: 'javascript:alert(1)' }),
      answer('github/issue_read', 'not found, number 9', { ...REPO, issue_number: 9 }, true),
    ],
  },
] as unknown as UIMessage[];

it.each([
  PAGE,
  'https://linear.app/kks/issue/KRI-5/probe',
  'https://linear.app/issue/KRI-6',
  `${GITHUB}/issues/2`,
  `${GITHUB}/pull/3`,
  `${GITHUB}/commit/abc1234`,
  `${GITHUB}/blob/HEAD/docs/a%20b.md`,
  `${GITHUB}/blob/HEAD/app/(auth)/[id]/page.tsx`,
  'https://sam.atlassian.net/wiki/spaces/A/pages/12',
  'https://sam.atlassian.net/browse/KAN-4',
  'https://tea.example/made?by=hand',
  KANBAN,
])('links %s, which was read', (address) => {
  expect(findSource(address, messages)).toBe(address);
  expect(citeSources(`See [it](@${address}) | [it](${address}).`, messages).match(/<source-chip href="/g)).toHaveLength(2);
});

it.each([
  PAGE.slice(0, -1),
  'https://linear.app/issue/KRI-7',
  'https://linear.app/kks/issue/KRI-5',
  `${GITHUB}/issues/9`,
  `${GITHUB}/issues/12`,
  `${GITHUB}/issues/2#issuecomment-9`,
  `${GITHUB}/blob/HEAD/secret.md`,
  `${GITHUB}/blob/HEAD/%zz`,
  `${GITHUB}/blob/HEAD/%2e%2e/%2e%2e/evil`,
  'https://github.com/someone/else/issues/2',
  'https://sam.atlassian.net/wiki/spaces/A/pages/1',
  'https://sam.atlassian.net/browse/KAN-40',
  'https://other.atlassian.net/browse/KAN-4',
  'https://evil.example/x.atlassian.net/browse/KAN-4',
  'https://menus.example/tea',
  'https://app.notion.com/p/made-up?told=secret',
  'https://tea.example/made',
  'javascript:alert(1)',
  'KRI-6',
  '',
])('gives no link to %s, which nobody read', (address) => {
  expect(findSource(address, messages)).toBeUndefined();
});

it('turns a source into a chip, one nobody read into plain words, and leaves other links alone', () => {
  const text = `From [K8s](@${PAGE}), [Nope](@KRI-99), [docs](@${GITHUB}/blob/HEAD/docs/a b.md) and [site](https://a.com).`;
  expect(citeSources(text, messages)).toBe(
    `From <source-chip href="${PAGE}">K8s</source-chip>, Nope, <source-chip href="${GITHUB}/blob/HEAD/docs/a%20b.md">docs</source-chip> and [site](https://a.com).`,
  );
});

it.each([`\`\`\`md\n- [Login](${GITHUB}/issues/2)\n\`\`\``, '`[label](@handle)`'])('leaves code as it was: %s', (text) => {
  expect(citeSources(text, messages)).toBe(text);
});

it('reads many sources from long answers without holding up the page', () => {
  const issues = Array.from({ length: 30 }, (_, index) => ({ number: index + 1, body: 'word '.repeat(150) }));
  const answers = Array.from({ length: 10 }, () => answer('github/list_issues', JSON.stringify(issues), REPO));
  const long = [{ id: '1', role: 'assistant', parts: answers }] as unknown as UIMessage[];
  const reply = issues.map(({ number }) => `[Issue](@${GITHUB}/issues/${number})`).join(' ');
  const startedAt = performance.now();
  expect(citeSources(reply, long).match(/<source-chip/g)).toHaveLength(30);
  expect(performance.now() - startedAt).toBeLessThan(100);
});

it.each([
  '<Source-Chip href="https://github.com/a/b">Real</source-chip>',
  '<[source-chip](@x) href="https://github.com/a/b">Real</[source-chip](@x)>',
])('never lets a reply write its own chip: %s', (text) => {
  expect(citeSources(text, messages)).not.toMatch(/<\/?source-chip/i);
});

it('knows each app by the addresses it is told to write', () => {
  for (const [id, { unsent = [] }] of Object.entries(ADDRESSES)) {
    for (const address of unsent) expect(findAppOf(address.replaceAll(/[{}]/g, ''))).toBe(id);
  }
  expect(findAppOf('https://sam.atlassian.net/wiki/spaces/A')).toBe('confluence');
  expect(findAppOf('https://tea.example')).toBeUndefined();
});
