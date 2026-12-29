import { render, screen } from '@testing-library/react';
import type { DynamicToolUIPart } from 'ai';
import { describe, expect, it, vi } from 'vitest';
import { AgentToolRenderer } from '@/features/agent/components/AgentToolRenderer';

vi.mock('@/features/agent/components/DiagramPreview', () => ({
  DiagramPreview: ({ content, type }: { content: string; type: string }) => (
    <pre data-testid="preview">{`${type}:${content}`}</pre>
  ),
}));

const part = (command: string, rest: object, toolName = 'run') =>
  ({ type: 'dynamic-tool', toolName, toolCallId: '1', input: { command }, ...rest }) as DynamicToolUIPart;

describe('AgentToolRenderer', () => {
  it.each([
    ['a running command', part('ls', { state: 'input-available' }), 'Looking at the board'],
    ['a finished command', part('ls', { state: 'output-available', output: { exitCode: 0, text: '' } }), 'Looked at the board'],
    ['its own summary', part('rm 1', { state: 'output-available', output: { exitCode: 0, text: '', summary: 'Deleted 1' } }), 'Deleted 1'],
    ['a failed command', part('rm 9', { state: 'output-available', output: { exitCode: 1, text: '[error] No element 9' } }), 'No element 9'],
    ['a crashed tool', part('ls', { state: 'output-error', errorText: 'Board closed' }), 'Board closed'],
    ['an unknown command', part('fly', { state: 'input-streaming' }), 'Working'],
    ['input that has not arrived', part('', { state: 'input-streaming', input: undefined }), 'Working'],
  ])('describes %s', (_name, toolPart, text) => {
    render(<AgentToolRenderer part={toolPart} />);
    expect(screen.getByText(text)).toBeInTheDocument();
  });

  it('previews a drawn diagram with its line breaks, but not one that failed', () => {
    const command = String.raw`write mermaid "graph TD\nA-->B"`;
    const { rerender } = render(
      <AgentToolRenderer part={part(command, { state: 'output-available', output: { exitCode: 0, text: '' } })} />,
    );
    expect(screen.getByTestId('preview').textContent).toBe('mermaid:graph TD\nA-->B');

    rerender(<AgentToolRenderer part={part(command, { state: 'output-available', output: { exitCode: 1, text: 'Bad' } })} />);
    expect(screen.queryByTestId('preview')).toBeNull();
  });

  it('never links a search result to a script', () => {
    const results = [
      { title: 'Safe', url: 'https://example.com/a', summary: '' },
      { title: 'Unsafe', url: 'javascript:alert(1)', summary: '' },
    ];
    render(<AgentToolRenderer part={part('', { state: 'output-available', output: { results } }, 'web_search')} />);
    expect(screen.getByRole('link', { hidden: true })).toHaveAttribute('href', 'https://example.com/a');
  });
});
