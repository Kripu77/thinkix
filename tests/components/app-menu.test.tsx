import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  BoardTransforms,
  PlaitBoard,
  Transforms,
  createBoard,
  withHistory,
  type PlaitElement,
} from '@plait/core';
import { useBoard } from '@plait-board/react-board';
import { exportAsPng, loadBoardFromFile, saveBoardToFile } from '@thinkix/file-utils';
import { AppMenu } from '@/features/toolbar/components/AppMenu';

const createStoredBoard = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({ useRouter: vi.fn() }));
vi.mock('@/features/storage', () => ({
  saveCanvas: vi.fn(),
  useBoardStore: (selector: (state: object) => unknown) =>
    selector({ boards: [], currentBoard: { id: 'board', name: 'Plan' }, createBoard: createStoredBoard }),
}));
vi.mock('@thinkix/file-utils', () => ({
  loadBoardFromFile: vi.fn(),
  saveBoardToFile: vi.fn(),
  exportAsPng: vi.fn(),
}));
vi.mock('@/features/board/hooks/use-board-state', () => ({ useBoardState: () => ({ state: {} }) }));
vi.mock('@/features/dialogs', () => ({
  MarkdownToMindmapDialog: () => null,
  MermaidToBoardDialog: () => null,
  MermaidIcon: () => null,
}));

const element = (id: string) => ({ id, type: 'geometry', points: [[0, 0], [1, 1]] }) as PlaitElement;
let board: PlaitBoard;

beforeEach(async () => {
  board = withHistory(createBoard([element('a')]));
  Transforms.insertNode(board, element('b'), [1]);
  await Promise.resolve();
  vi.spyOn(PlaitBoard, 'getElementHost').mockReturnValue({} as never);
  vi.spyOn(BoardTransforms, 'fitViewport').mockImplementation(() => {});
  vi.mocked(useBoard).mockReturnValue(board);
  render(<AppMenu boardName="Plan" />);
});

describe('AppMenu', () => {
  it('opens a file with the shortcut as a new board, leaving the current one alone', async () => {
    vi.mocked(loadBoardFromFile).mockResolvedValue({ name: 'Trip', elements: [element('c')] } as never);
    fireEvent.keyDown(window, { key: 'o', metaKey: true });

    await waitFor(() => expect(createStoredBoard).toHaveBeenCalled());
    expect(createStoredBoard.mock.calls[0]).toMatchObject(['Trip', { elements: [{ id: 'c' }] }]);
    expect(board.children).toHaveLength(2);
  });

  it('saves with the shortcut instead of the browser page dialog', async () => {
    await act(async () => {
      expect(fireEvent.keyDown(window, { key: 's', ctrlKey: true })).toBe(false);
    });
    expect(saveBoardToFile).toHaveBeenCalledWith(board, 'Plan');
  });

  it('shows why a file could not be opened and leaves the board alone', async () => {
    vi.mocked(loadBoardFromFile).mockRejectedValue(new Error('This file is not valid JSON.'));
    fireEvent.keyDown(window, { key: 'o', metaKey: true });
    expect(await screen.findByText('This file is not valid JSON.')).toBeInTheDocument();
    expect(board.children).toHaveLength(2);
  });

  it('lets the user try again after a failed export', async () => {
    vi.mocked(exportAsPng).mockRejectedValue(new Error('too large'));
    const user = userEvent.setup();
    await user.click(screen.getByTestId('app-menu-button'));
    await user.click(await screen.findByTestId('app-menu-export-trigger'));
    fireEvent.click(await screen.findByTestId('app-menu-export-png-transparent'));
    expect(await screen.findByText('too large')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'OK' }));
    expect(screen.getByTestId('app-menu-button')).toBeEnabled();
  });

  it('opens the sponsors page in a new tab, leaving the board open', async () => {
    const user = userEvent.setup();
    await user.click(screen.getByTestId('app-menu-button'));
    await user.click(await screen.findByTestId('app-menu-account-trigger'));
    const link = await screen.findByRole('menuitem', { name: 'Support Thinkix' });
    expect(link).toHaveAttribute('href', 'https://github.com/sponsors/Kripu77');
    expect(link).toHaveAttribute('target', '_blank');
  });

  it('clears the board only after confirmation', async () => {
    const user = userEvent.setup();
    await user.click(screen.getByTestId('app-menu-button'));
    await user.click(await screen.findByTestId('app-menu-clear-board'));
    expect(board.children).toHaveLength(2);
    await user.click(await screen.findByTestId('clear-board-confirm'));
    expect(board.children).toEqual([]);
    expect(board.history.undos).toEqual([]);
  });
});
