import { fireEvent, render, screen } from '@testing-library/react';
import type { DynamicToolUIPart } from 'ai';
import { describe, expect, it, vi } from 'vitest';
import { AgentToolRenderer } from '@/features/agent/components/AgentToolRenderer';

vi.mock('@/features/connectors/components/AppLogo', () => ({ AppLogo: () => null }));

const part = (command: string, rest: object, toolName = 'run') =>
  ({ type: 'dynamic-tool', toolName, toolCallId: '1', input: { command }, ...rest }) as DynamicToolUIPart;

const LINE = { isActive: true, isLatest: true, onConnect: () => {}, onShowDrawing: () => {} };

describe('AgentToolRenderer', () => {
  it.each([
    ['a finished command', part('ls', { state: 'output-available', output: { exitCode: 0, text: '' } }), 'Looked at the board'],
    ['its own summary', part('rm 1', { state: 'output-available', output: { exitCode: 0, text: '', summary: 'Deleted 1' } }), 'Deleted 1'],
    ['a failed command', part('rm 9', { state: 'output-available', output: { exitCode: 1, text: '[error] rm: x9: No such element' } }), 'Deleting elements didn’t work'],
    ['a crashed tool', part('ls', { state: 'output-error', errorText: 'Board closed' }), 'Board closed'],
    ['input that has not arrived', part('', { state: 'input-streaming', input: undefined }), 'Working'],
  ])('describes %s', (_name, toolPart, text) => {
    render(<AgentToolRenderer {...LINE} part={toolPart} />);
    expect(screen.getByText(text)).toBeInTheDocument();
  });

  it('never links a search result to a script', () => {
    const results = [
      { title: 'Safe', url: 'https://example.com/a', summary: '' },
      { title: 'Unsafe', url: 'javascript:alert(1)', summary: '' },
    ];
    render(<AgentToolRenderer {...LINE} part={part('', { state: 'output-available', output: { results } }, 'web_search')} />);
    fireEvent.click(screen.getByRole('button'));
    expect(screen.getByRole('link')).toHaveAttribute('href', 'https://example.com/a');
  });

  const use = (tool: string, input: object, output: object) =>
    ({ ...part('', { state: 'output-available', output }, 'use_connector'), input: { tool, input } }) as DynamicToolUIPart;
  const where = { owner: 'Kripu77', repo: 'thinkix' };

  it.each([
    ['a read', use('github/list_issues', where, { text: '' }), 'Read the issues in Kripu77/thinkix'],
    ['one issue', use('github/issue_read', { ...where, issue_number: 84 }, { text: '' }), 'Read issue 84 in Kripu77/thinkix'],
    ['a read without a repository', use('github/search_code', { query: 'x' }, { text: '' }), 'Searched code on GitHub'],
    ['a new issue', use('github/issue_write', { ...where, method: 'create' }, { text: '{"url":"https://github.com/a/b/issues/84"}' }), 'Opened issue 84 in Kripu77/thinkix'],
    ['a write without a number', use('github/issue_write', { ...where, method: 'create' }, { text: '' }), 'Opened an issue in Kripu77/thinkix'],
    ['a refused write', use('github/issue_write', where, { text: '', answer: 'no' }), 'You said no, so nothing was sent'],
    ['a failed write', use('github/issue_write', where, { text: '', isError: true }), 'Writing to GitHub didn’t work'],
    ['a failed read', use('github/get_me', {}, { text: '', isError: true }), 'Reading GitHub didn’t work'],
    ['a tool that is not there', use('slack/say', {}, { text: '', isError: true }), 'Reading a connected app didn’t work'],
    ['the folder', part('ls connectors', { state: 'input-available' }), 'Looking at your connected apps'],
    ['an app in the folder', part('cat connectors/github/get_me', { state: 'input-available' }), 'Looking up GitHub'],
  ])('describes %s of a connected app', async (_name, toolPart, text) => {
    render(<AgentToolRenderer {...LINE} part={toolPart} />);
    expect(await screen.findByText(text)).toBeInTheDocument();
  });
});
