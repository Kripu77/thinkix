import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { NicknameDialog } from '@thinkix/collaboration';

describe('collaboration dialogs', () => {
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
});
