import { expect, it } from 'vitest';
import { findConnector, findTool } from '@/features/connectors/catalog';
import { checkInputs } from '@/scripts/connector-inputs';
import github from '../connector-tools/github.json';
import granola from '../connector-tools/granola.json';
import jira from '../connector-tools/jira.json';
import linear from '../connector-tools/linear.json';
import notion from '../connector-tools/notion.json';
import posthog from '../connector-tools/posthog.json';

const LISTS = { github, linear, notion, jira, granola, posthog };

const IDS = ['github', 'linear', 'notion', 'jira', 'granola', 'posthog'] as const;

it.each(IDS)('shows the inputs of %s as the app has them', (id) => {
  expect(checkInputs(findConnector(id)!.tools, LISTS[id])).toEqual([]);
});

it.each([
  ['list_issues', 'owner, state?=OPEN|CLOSED, …', 'needs repo'],
  ['list_issues', 'owner, repo?, …', 'repo has the wrong mark'],
  ['list_issues', 'owner, repo, state?=open|CLOSED, …', "state can't be open"],
  ['list_issues', 'owner, repo, nothing?, …', 'has no nothing'],
  ['list_issues', 'owner, repo', 'is wrong about having more inputs'],
  ['issue_read', 'method=get, owner, repo, issue_number, …', 'method is wrong about having more choices'],
  ['gone', '', 'is not offered'],
])('notices when %s(%s) is wrong', (name, input, problem) => {
  const tool = { name, input, title: '', done: '', access: 'read', action: 'list' } as const;
  expect(checkInputs([tool], github)).toContain(`${name} ${problem}`);
});

it('names the new Linear issue from the answer Linear gives', () => {
  const tool = findTool('linear', 'CreateIssue');
  if (tool?.access !== 'write') throw new Error('CreateIssue has to be a write tool.');
  const answer = 'issue:\n id: 1b36c904-78c9-41db-b15a-fd7167ba1e3d\n title: Hi\n identifier: KRI-6';
  expect(tool.describe({ title: 'Hi' }, answer).done).toBe('Created KRI-6');
});
