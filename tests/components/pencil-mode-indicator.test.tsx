import { expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { PencilModeIndicator } from '@/features/board/components/PencilModeIndicator';
import { useBoardState } from '@/features/board/hooks/use-board-state';

vi.mock('@/features/board/hooks/use-board-state', () => ({ useBoardState: vi.fn() }));

function renderIndicator(isPencilMode: boolean) {
  const setPencilMode = vi.fn();
  vi.mocked(useBoardState).mockReturnValue({ state: { isPencilMode }, setPencilMode } as never);
  render(<PencilModeIndicator />);
  return setPencilMode;
}

it('shows only in pencil mode, and lets the user leave it', () => {
  renderIndicator(false);
  expect(screen.queryByRole('status')).toBeNull();

  const setPencilMode = renderIndicator(true);
  expect(screen.getByRole('status')).toHaveAccessibleName(/touch input is disabled/i);
  fireEvent.click(screen.getByRole('button', { name: 'Exit pencil mode' }));
  expect(setPencilMode).toHaveBeenCalledWith(false);
});
