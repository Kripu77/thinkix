import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createBoard, getSelectedElements, PlaitBoard } from '@plait/core';
import { MindElement } from '@plait/mind';
import { useBoard } from '@plait-board/react-board';
import { useBoardState } from '@/features/board/hooks/use-board-state';
import { ReadyConnectorsProvider } from '@/features/connectors/ready-connectors';
import { usePresentStore } from '@/features/present/present-store';
import { AppMenu } from '@/features/toolbar/components/AppMenu';
import { useCommandKeys } from '@/features/toolbar/components/use-command-keys';
import { MAIN_GROUPS, useCommands } from '@/features/toolbar/components/use-commands';

const openBoard = vi.hoisted(() => vi.fn());
const push = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));
vi.mock('@/features/board/hooks/use-board-state', () => ({ useBoardState: vi.fn() }));
vi.mock('@/features/storage', () => {
  const boards = Array.from({ length: 11 }, (_, index) => ({ id: `${index + 1}`, name: `Plan ${index + 1}` }));
  const store = { boards, currentBoard: boards[0] };
  return { saveCanvas: vi.fn(), useBoardStore: (select: (state: object) => unknown) => select(store) };
});
vi.mock('@/features/sync/open-board', () => ({ openBoard }));
vi.mock('@/features/dialogs', () => ({
  MarkdownToMindmapDialog: () => null,
  MermaidToBoardDialog: () => null,
  MermaidIcon: () => null,
}));

const setActiveTool = vi.fn();

function press(keys: string, target: Element | Window = window, more: KeyboardEventInit = {}) {
  const parts = keys.split('+');
  const key = parts.at(-1)!;
  const hasOption = parts.includes('alt');
  return fireEvent.keyDown(target, {
    key: hasOption ? '¡' : key,
    keyCode: key.length === 1 ? key.toUpperCase().charCodeAt(0) : 0,
    metaKey: parts.includes('mod'),
    shiftKey: parts.includes('shift'),
    altKey: hasOption,
    ...more,
  });
}

beforeEach(() => {
  const board = createBoard([]);
  vi.spyOn(PlaitBoard, 'hasBeenTextEditing').mockReturnValue(false);
  vi.mocked(useBoard).mockReturnValue(board);
  vi.mocked(useBoardState).mockReturnValue({ board, state: { activeTool: 'draw' }, setActiveTool } as never);
});

describe('command keys', () => {
  const ran = vi.fn();
  const menu = new Proxy({}, { get: () => () => {} }) as Parameters<typeof useCommands>[0];

  function listCommands() {
    const { result } = renderHook(() => {
      const commands = useCommands({ ...menu, startSharing: ran, changeNickname: ran, stopSharing: ran });
      useCommandKeys(commands.map((command) => ({ ...command, run: () => ran(command.id) })));
      return commands;
    }, { wrapper: ({ children }) => <ReadyConnectorsProvider ready={['github']}>{children}</ReadyConnectorsProvider> });
    return result.current;
  }

  it('runs every command from the keys it shows, and no two share keys', () => {
    const commands = listCommands();
    for (const { id, keys } of commands.filter((command) => command.keys)) {
      press(keys!);
      expect(ran, `${id} on ${keys}`).toHaveBeenLastCalledWith(id);
    }
    const withoutKeys = commands.filter(({ group, keys }) => !keys && MAIN_GROUPS.some((name) => name === group));
    expect(withoutKeys).toEqual([]);
  });

  it('offers connectors only when an app is ready', () => {
    listCommands().find(({ id }) => id === 'connectors')?.run();
    expect(push).toHaveBeenCalledWith('/connectors');

    const { result } = renderHook(() => useCommands(menu));
    expect(result.current.map(({ id }) => id)).not.toContain('connectors');
  });

  // Plait, the browser and macOS answer these.
  it.each(['z', 'shift+z', 'y', 'a', 'c', 'x', 'v', 'd', 'g', 'shift+g', '/', '[', ']', '0', '1', 't', 'n', 'w', 'p', 'l', 'r', 'f', 'q'])(
    'leaves ⌘%s alone',
    (keys) => {
      listCommands();
      expect(press(`mod+${keys}`)).toBe(true);
      expect(ran).not.toHaveBeenCalled();
    },
  );

  it('keeps quiet while a key is held, in a field, a dialog, on-canvas text, a mind map and a talk', () => {
    listCommands();
    render(<><input /><div role="dialog" /></>);
    press('shift+H', window, { repeat: true });
    press('shift+H', screen.getByRole('textbox'));
    press('alt+2', screen.getByRole('dialog'));

    vi.mocked(PlaitBoard.hasBeenTextEditing).mockReturnValueOnce(true);
    press('shift+H');

    vi.spyOn(MindElement, 'isMindElement').mockReturnValueOnce(true);
    vi.mocked(getSelectedElements).mockReturnValueOnce([{ id: 'idea' }]);
    press('shift+H');

    act(() => usePresentStore.setState({ presenting: { frameId: null, startedAt: 1 } }));
    press('shift+H');
    act(() => usePresentStore.setState({ presenting: null }));
    expect(ran).not.toHaveBeenCalled();

    press('shift+H');
    expect(ran).toHaveBeenCalledWith('handdrawn');
  });
});

it('picks a tool by its letter, with Caps Lock on, and another with Shift', () => {
  render(<AppMenu />);
  fireEvent.keyDown(window, { key: 'R' });
  expect(setActiveTool).toHaveBeenLastCalledWith('rectangle');
  fireEvent.keyDown(window, { key: 'R', shiftKey: true });
  expect(setActiveTool).toHaveBeenLastCalledWith('roundRectangle');
});

describe('CommandPalette', () => {
  const findSearch = () => screen.findByRole('combobox');

  it('opens a second page, and goes back with Backspace, then Escape, before it closes', async () => {
    render(<AppMenu />);
    press('mod+k');
    await userEvent.type(await findSearch(), 'change theme{Enter}');
    expect(await findSearch()).toHaveValue('');
    expect(screen.getAllByRole('option').map(({ textContent }) => textContent)).toContain('Retro');
    expect(screen.queryByRole('option', { name: 'Eraser' })).toBeNull();

    await userEvent.keyboard('x{Backspace}');
    expect(screen.queryByRole('option', { name: 'Eraser' })).toBeNull();
    await userEvent.keyboard('{Backspace}');
    expect(screen.getByRole('option', { name: 'Eraser' })).toBeInTheDocument();

    await userEvent.keyboard('switch{Enter}{Escape}');
    expect(screen.getByRole('option', { name: 'Eraser' })).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('combobox')).toBeNull();
  });

  it('hides boards, formats and themes until a search on the first page finds them', async () => {
    render(<AppMenu />);
    press('mod+k');
    expect(await screen.findByRole('option', { name: 'Eraser' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Plan 11' })).toBeNull();
    await userEvent.type(await findSearch(), 'plan 11{Enter}');
    expect(openBoard).toHaveBeenCalledWith({ id: '11', name: 'Plan 11' });
  });

  it('gives the keyboard back to where it was', async () => {
    render(<><button>Before</button><AppMenu /></>);
    screen.getByText('Before').focus();
    press('mod+k');
    await userEvent.type(await findSearch(), '{Escape}');
    await vi.waitFor(() => expect(screen.getByText('Before')).toHaveFocus());
  });

  it('asks before it clears the board', async () => {
    render(<AppMenu />);
    press('shift+X');
    expect(await screen.findByTestId('clear-board-confirm')).toBeInTheDocument();
  });
});
