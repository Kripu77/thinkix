import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import {
  PromptInput,
  PromptInputSubmit,
  PromptInputTextarea,
} from '@/features/agent/components/ai-elements/prompt-input';

vi.mock('@thinkix/ui', () => ({
  Button: ({
    children,
    ...props
  }: React.ButtonHTMLAttributes<HTMLButtonElement>) => (
    <button {...props}>{children}</button>
  ),
  Textarea: (props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea {...props} />,
  Select: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  SelectContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  SelectItem: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  SelectTrigger: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  cn: (...classes: Array<string | false | null | undefined>) =>
    classes.filter(Boolean).join(' '),
}));

describe('PromptInput', () => {
  it('clears the textarea while sending, and restores it when submit returns false', async () => {
    const user = userEvent.setup();
    let resolveSubmit: ((value: boolean) => void) | null = null;
    const handleSubmit = vi.fn().mockImplementation(
      () =>
        new Promise<boolean>((resolve) => {
          resolveSubmit = resolve;
        }),
    );

    render(
      <PromptInput onSubmit={handleSubmit}>
        <PromptInputTextarea aria-label="Prompt" />
        <PromptInputSubmit />
      </PromptInput>,
    );

    const textarea = screen.getByLabelText('Prompt');
    await user.type(textarea, 'needs api key');
    await user.click(screen.getByRole('button', { name: /send/i }));

    expect(handleSubmit).toHaveBeenCalledWith(
      { text: 'needs api key', files: [] },
      expect.any(Object),
    );
    expect(textarea).toHaveValue('');

    resolveSubmit?.(false);

    await waitFor(() => {
      expect(textarea).toHaveValue('needs api key');
    });
  });

  it('keeps an unsent message when the page is left and opened again', async () => {
    const prompt = (
      <PromptInput draftKey="draft" onSubmit={() => false}>
        <PromptInputTextarea aria-label="Prompt" />
      </PromptInput>
    );
    const { unmount } = render(prompt);
    await userEvent.type(screen.getByLabelText('Prompt'), 'one more');
    unmount();
    render(prompt);
    expect(screen.getByLabelText('Prompt')).toHaveValue('one more');
  });
});
