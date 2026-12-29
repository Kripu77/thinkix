import { fireEvent, render, screen } from '@testing-library/react';
import type { DynamicToolUIPart } from 'ai';
import { describe, expect, it } from 'vitest';
import { AgentToolRenderer } from '@/features/agent/components/AgentToolRenderer';

const part = (command: string, rest: object, toolName = 'run') =>
  ({ type: 'dynamic-tool', toolName, toolCallId: '1', input: { command }, ...rest }) as DynamicToolUIPart;

describe('AgentToolRenderer', () => {
  it.each([
    ['a running command', part('ls', { state: 'input-available' }), 'Looking at the board'],
    ['a finished command', part('ls', { state: 'output-available', output: { exitCode: 0, text: '' } }), 'Looked at the board'],
    ['its own summary', part('rm 1', { state: 'output-available', output: { exitCode: 0, text: '', summary: 'Deleted 1' } }), 'Deleted 1'],
    ['a failed command', part('rm 9', { state: 'output-available', output: { exitCode: 1, text: '[error] rm: x9: No such element' } }), 'Deleting elements didn’t work'],
    ['a crashed tool', part('ls', { state: 'output-error', errorText: 'Board closed' }), 'Board closed'],
    ['a drawing on its way', part('', { state: 'input-streaming', input: { drawing: 'flow' } }, 'draw'), 'Drawing'],
    ['an unknown command', part('fly', { state: 'input-streaming' }), 'Working'],
    ['input that has not arrived', part('', { state: 'input-streaming', input: undefined }), 'Working'],
  ])('describes %s', (_name, toolPart, text) => {
    render(<AgentToolRenderer isActive onShowDrawing={() => {}} part={toolPart} />);
    expect(screen.getByText(text)).toBeInTheDocument();
  });

  it('never links a search result to a script', () => {
    const results = [
      { title: 'Safe', url: 'https://example.com/a', summary: '' },
      { title: 'Unsafe', url: 'javascript:alert(1)', summary: '' },
    ];
    render(<AgentToolRenderer isActive onShowDrawing={() => {}} part={part('', { state: 'output-available', output: { results } }, 'web_search')} />);
    fireEvent.click(screen.getByRole('button'));
    expect(screen.getByRole('link')).toHaveAttribute('href', 'https://example.com/a');
  });
});
