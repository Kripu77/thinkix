import type { UIMessage } from 'ai';
import { expect, it } from 'vitest';
import { citeSources, findSource } from '@/features/agent/sources';
import { findConnector } from '@/features/connectors/catalog';

const PAGE = 'https://app.notion.com/p/7814191c586e4680b3f389ca30f55813';
const TWINS = ['aaaaaaaa586e4680b3f389ca30f55813', 'aaaaaaaa586e4680b3f389ca30f55814'];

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
      answer('notion/notion-list-pages', `{"results":[{"type":"page","url":"${PAGE}?pvs=204","title":"K8s \\"Architecture\\""}]}`),
      answer('notion/notion-search', TWINS.map((id) => `https://app.notion.com/p/${id}`).join(' ')),
      answer('linear/ListIssues', 'issues:\n -\n  id: 1b36\n  title: Fix the login\n  identifier: KRI-6\n -\n  identifier: KRI-70'),
      answer('linear/RetrieveEntities', 'url: https://linear.app/kks/issue/KRI-5/probe\nidentifier: KRI-5'),
      answer('github/list_issues', '{"issues":[{"labels":[],"number":2,"title":"Broken menu","user":{"login":"a"}}]}', REPO),
      answer('github/get_file_contents', 'words', { ...REPO, path: 'docs/a b.md' }),
      answer('github/list_commits', '{"html_url":"https://github.com/Kripu77/thinkix/commit/abc1234"}', REPO),
      answer('github/list_issues', '{"number":3,"title":"Login | signup"},{"number":120}', REPO),
      answer('github/get_file_contents', 'see ../../evil', { ...REPO, path: 'app/(auth)/[id]/page.tsx' }),
      answer('github/list_issues', '{"number":7,"title":"Broken \\q title"}', REPO),
      answer('confluence/searchConfluence', '{"url":"https://sam.atlassian.net/wiki/spaces/A/pages/12"}'),
      answer('jira/getAccessibleAtlassianResources', '[{"id":"1324a887","url":"https://sam.atlassian.net"}]'),
      answer('jira/searchJiraIssuesUsingJql', '{"issues":[{"id":"10001","key":"KAN-4","fields":{"summary":"Pay by card, as on \\"https://old.atlassian.net\\""}}]}'),
      searched({ title: 'How tea is made', url: 'https://tea.example/made?by=hand' }, { title: 'Bad', url: 'javascript:alert(1)' }),
      answer('github/issue_read', 'not found, number 9', { ...REPO, issue_number: 9 }, true),
    ],
  },
] as unknown as UIMessage[];

it.each([
  ['7814191c-586e-4680-b3f3-89ca30f55813', { url: PAGE, title: 'K8s "Architecture"' }],
  ['KRI-6', { url: 'https://linear.app/issue/KRI-6', title: 'Fix the login' }],
  ['KRI-5', { url: 'https://linear.app/kks/issue/KRI-5', title: 'KRI-5' }],
  ['Kripu77/thinkix#2', { url: 'https://github.com/Kripu77/thinkix/issues/2', title: 'Broken menu' }],
  ['Kripu77/thinkix/docs/a b.md', { url: 'https://github.com/Kripu77/thinkix/blob/HEAD/docs/a%20b.md', title: 'Kripu77/thinkix/docs/a b.md' }],
  ['Kripu77/thinkix/commit/abc1234', { url: 'https://github.com/Kripu77/thinkix/commit/abc1234', title: 'Kripu77/thinkix/commit/abc1234' }],
  ['Kripu77/thinkix#7', { url: 'https://github.com/Kripu77/thinkix/issues/7', title: 'Kripu77/thinkix#7' }],
  ['https://sam.atlassian.net/wiki/spaces/A/pages/12', { url: 'https://sam.atlassian.net/wiki/spaces/A/pages/12' }],
  ['KAN-4', { url: 'https://sam.atlassian.net/browse/KAN-4', title: 'KAN-4' }],
  ['https://tea.example/made?by=hand', { url: 'https://tea.example/made?by=hand', title: 'How tea is made' }],
  ['https://sam.atlassian.net/wiki/spaces/A/pages/1', undefined],
  ['https://tea.example/made', undefined],
  ['javascript:alert(1)', undefined],
  ['KAN-40', undefined],
  ['aaaaaaaa', undefined],
  ['Kripu77/thinkix#9', undefined],
  ['Kripu77/thinkix#12', undefined],
  ['KRI-7', undefined],
  ['someone/else#2', undefined],
  ['Kripu77/thinkix/secret.md', undefined],
])('finds %s only when it was read', (reference, source) => {
  expect(findSource(reference, messages)).toEqual(source);
});

it('turns a source in a reply into a chip, and an unknown one into plain words', () => {
  expect(citeSources('From [K8s](@7814191c), [Nope](@KRI-99) and [site](https://a.com).', messages)).toBe(
    `From <source-chip href="${PAGE}" title="K8s &#34;Architecture&#34;">K8s</source-chip>, Nope and [site](https://a.com).`,
  );
});

it.each([
  [`${PAGE}?pvs=204`, PAGE],
  ['https://linear.app/someone-else/KRI-5', 'https://linear.app/kks/issue/KRI-5'],
  ['https://github.com/Kripu77/thinkix/pull/2', 'https://github.com/Kripu77/thinkix/issues/2'],
  ['https://github.com/Kripu77/thinkix/commit/abc1234', 'https://github.com/Kripu77/thinkix/commit/abc1234'],
  ['https://github.com/Kripu77/thinkix/blob/HEAD/docs/a%20b.md', 'https://github.com/Kripu77/thinkix/blob/HEAD/docs/a%20b.md'],
])('opens only what was really read, whatever address was written: %s', (written, url) => {
  expect(citeSources(`[It](${written})`, messages)).toContain(`<source-chip href="${url}"`);
});

it.each([
  '[It](https://github.com/Kripu77/thinkix/pull/2/files)',
  '[It](https://github.com/Kripu77/thinkix/blob/dev/docs/a%20b.md)',
  '[It](https://github.com/Kripu77/thinkix/%2e%2e/%2e%2e/evil)',
  '[It](https://github.com/Kripu77/thinkix/issues/2#issuecomment-9)',
  '```md\n- [Login](https://github.com/Kripu77/thinkix/issues/2)\n```',
  '`[label](@handle)`',
])('leaves an address nobody read, and all code, as it was: %s', (text) => {
  expect(citeSources(text, messages)).toBe(text);
});

it.each([
  ['[docs](@Kripu77/thinkix/docs/a b.md)', 'blob/HEAD/docs/a%20b.md'],
  ['[[id]/page.tsx](@Kripu77/thinkix/app/(auth)/[id]/page.tsx)', 'blob/HEAD/app/(auth)/%5Bid%5D/page.tsx'],
])('links a file whose name has spaces or brackets: %s', (text, path) => {
  expect(citeSources(text, messages)).toContain(`<source-chip href="https://github.com/Kripu77/thinkix/${path}"`);
});

it('keeps a table whole when a title has a line in it', () => {
  expect(citeSources('| [Login](@Kripu77/thinkix#3) | Open |', messages).split('|')).toHaveLength(4);
});

it('finds a title in a long answer without holding up the page', () => {
  const long = [{ id: '1', role: 'assistant', parts: [
    answer('github/list_issues', `{"number":1,"body":"${'word '.repeat(4500)}"},{"number":2,"title":"Menu"}`, REPO),
  ] }] as unknown as UIMessage[];
  const startedAt = performance.now();
  expect(findSource('Kripu77/thinkix#2', long)?.title).toBe('Menu');
  expect(performance.now() - startedAt).toBeLessThan(50);
});

it.each([
  '<Source-Chip href="https://github.com/a/b">Real</source-chip>',
  '<[source-chip](@x) href="https://github.com/a/b">Real</[source-chip](@x)>',
])('never lets a reply write its own chip: %s', (text) => {
  expect(citeSources(text, messages)).not.toMatch(/<\/?source-chip/i);
});

it('links every kind of GitHub id the assistant is shown', () => {
  const shown = findConnector('github')!.source.match(/owner\/repo[^\s,]+/g)!;
  const read = [{ id: '1', role: 'assistant', parts: [
    answer('github/list_issues', '{"number":12}', { owner: 'owner', repo: 'repo' }),
    answer('github/get_file_contents', 'words', { owner: 'owner', repo: 'repo', path: 'src/login.ts' }),
  ] }] as unknown as UIMessage[];
  expect(shown.map((id) => findSource(id, read)?.url)).toEqual([
    'https://github.com/owner/repo/issues/12',
    'https://github.com/owner/repo/blob/HEAD/src/login.ts',
  ]);
});
