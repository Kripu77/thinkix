import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NicknameDialog, logger } from '@thinkix/collaboration';
import { CollaborationStartDialog } from '@/features/collaboration';

describe('collaboration dialogs', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('nickname dialog saves a trimmed name, refuses a blank one, and starts from the current name each time', () => {
    const onSave = vi.fn();
    const dialog = (open: boolean, currentName: string) => (
      <NicknameDialog open={open} onOpenChange={() => {}} currentName={currentName} onSave={onSave} />
    );
    const { rerender } = render(dialog(true, 'Old'));

    fireEvent.change(screen.getByLabelText('Nickname'), { target: { value: '   ' } });
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Nickname'), { target: { value: '  New  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSave).toHaveBeenCalledExactlyOnceWith('New');

    rerender(dialog(false, 'Newer'));
    rerender(dialog(true, 'Newer'));
    expect(screen.getByLabelText('Nickname')).toHaveValue('Newer');
  });

  it.each([
    ['confirms a copied link', () => Promise.resolve(), 'Copied'],
    ['says so when the clipboard is blocked', () => Promise.reject(new Error('denied')), /blocked copying/],
  ])('start dialog %s', async (_name, writeText, label) => {
    vi.spyOn(logger, 'error').mockImplementation(() => {});
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    render(<CollaborationStartDialog open onOpenChange={() => {}} roomId="a" />);

    fireEvent.click(screen.getByRole('button', { name: 'Copy link' }));

    expect(await screen.findByText(label)).toBeInTheDocument();
  });
});
