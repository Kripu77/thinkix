import { expect, it } from 'vitest';
import { CATALOG } from '@/features/connectors/catalog';
import { checkInputs } from '@/scripts/connector-inputs';
import github from '../connector-tools/github.json';
import linear from '../connector-tools/linear.json';
import notion from '../connector-tools/notion.json';

const LISTS = { github, linear, notion };

it.each(CATALOG)('shows the inputs of $name as the app has them', ({ id, tools }) => {
  expect(checkInputs(tools, LISTS[id])).toEqual([]);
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
