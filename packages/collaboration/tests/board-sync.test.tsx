import { useLayoutEffect } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, waitFor } from '@testing-library/react';
import * as Y from 'yjs';
import { ThemeColorMode, type PlaitBoard } from '@plait/core';
import { useSyncBus, type BoardElement } from '@thinkix/collaboration';
import { CollaborativeBoard } from '@/features/collaboration';
import { BoardDoc } from '../src/board-doc';
import * as boardState from '@/features/board/hooks/use-board-state';

const { store, transport } = vi.hoisted(() => ({
  store: { currentBoard: {} as { joinedRoomId?: string }, updateBoardTheme: vi.fn(), markRoomFilled: vi.fn() },
  transport: { holdSync: false, providers: [] as { online: boolean; sync: () => void }[] },
}));

vi.mock('@/features/board/hooks/use-board-state', async () => {
  const { createContext, useContext } = await import('react');
  const BoardContext = createContext<unknown>(null);
  return { BoardContext, useBoardState: () => ({ board: useContext(BoardContext) }) };
});
vi.mock('@/features/board/grid', () => ({ refreshGrid: vi.fn() }));
vi.mock('@/features/comments', () => ({ CommentRoom: () => null }));
vi.mock('@thinkix/storage', () => {
  const useBoardStore = (selector: (s: typeof store) => unknown) => selector(store);
  return { useBoardStore: Object.assign(useBoardStore, { getState: () => store }) };
});

async function liveblocksReact() {
  const { createContext, createElement, useContext, useMemo } = await import('react');
  const RoomId = createContext('');
  const noop = () => {};
  const nobody: never[] = [];
  return {
    LiveblocksProvider: ({ children }: { children: React.ReactNode }) => children,
    RoomProvider: ({ id, children }: { id: string; children: React.ReactNode }) =>
      createElement(RoomId.Provider, { value: id }, children),
    useRoom: () => {
      const id = useContext(RoomId);
      return useMemo(() => ({ id, reconnect: noop }), [id]);
    },
    useStatus: () => 'connected',
    useUpdateMyPresence: () => noop,
    useErrorListener: noop,
    shallow: Object.is,
    useOthers: () => nobody,
  };
}
vi.mock('../src/components/cursor-overlay', () => ({ CursorOverlay: () => null }));
vi.mock('../src/hooks/use-cursor-tracking', () => ({ useCursorTracking: () => new Map() }));
vi.mock('@liveblocks/react', liveblocksReact);

vi.mock('@liveblocks/yjs', async () => {
  const Yjs = await import('yjs');
  const servers = new Map<string, Y.Doc>();
  class LiveblocksYjsProvider {
    online = true;
    synced = false;
    private listeners = new Set<(synced: boolean) => void>();
    private server: Y.Doc;
    constructor(room: { id: string }, private doc: Y.Doc) {
      this.server = servers.get(room.id) ?? new Yjs.Doc();
      servers.set(room.id, this.server);
      doc.on('update', this.push);
      this.server.on('update', this.pull);
      transport.providers.push(this);
      if (!transport.holdSync) queueMicrotask(this.sync);
    }
    push = (update: Uint8Array, origin: unknown) => {
      if (this.online && origin !== 'backend') Yjs.applyUpdate(this.server, update, this);
    };
    pull = (update: Uint8Array, origin: unknown) => {
      if (this.online && this.synced && origin !== this) Yjs.applyUpdate(this.doc, update, 'backend');
    };
    sync = () => {
      Yjs.applyUpdate(this.doc, Yjs.encodeStateAsUpdate(this.server), 'backend');
      Yjs.applyUpdate(this.server, Yjs.encodeStateAsUpdate(this.doc), this);
      this.synced = true;
      this.listeners.forEach((listener) => listener(true));
    };
    on(_event: string, listener: (synced: boolean) => void) {
      this.listeners.add(listener);
    }
    off(_event: string, listener: (synced: boolean) => void) {
      this.listeners.delete(listener);
    }
    destroy() {
      this.doc.off('update', this.push);
      this.server.off('update', this.pull);
    }
  }
  return { LiveblocksYjsProvider };
});

const { BoardContext } = boardState as unknown as { BoardContext: React.Context<unknown> };
const rect = (id: string, x = 0): BoardElement => ({ id, type: 'geometry', points: [[x, 0], [x + 1, 1]], x });
const ids = (peer: { board: { children: BoardElement[] } }) => peer.board.children.map(({ id }) => id);
const flush = () => act(async () => { await new Promise((resolve) => setTimeout(resolve)); });

async function enterRoom<T>(show: () => T): Promise<T> {
  const visits = transport.providers.length;
  const shown = show();
  await waitFor(() => expect(transport.providers.length).toBeGreaterThan(visits));
  await flush();
  return shown;
}

let roomId: string;
let roomCount = 0;

async function join(initial: BoardElement[] = [], room = roomId, joinedRoomId?: string) {
  store.currentBoard = { joinedRoomId };
  const board = { children: initial, viewport: { zoom: 1 }, theme: { themeColorMode: 'default' }, undo: vi.fn(), redo: vi.fn() };
  let emitLocalChange: (elements: BoardElement[]) => void = () => {};

  function BoardHost() {
    const sync = useSyncBus();
    useLayoutEffect(() => {
      emitLocalChange = sync.emitLocalChange;
      return sync.syncBus.subscribeToRemoteChanges((elements) => {
        board.children = elements;
      });
    }, [sync]);
    return null;
  }

  const tree = (id: string) => (
    <BoardContext.Provider value={board as unknown as PlaitBoard}>
      <CollaborativeBoard roomId={id}>
        <BoardHost />
      </CollaborativeBoard>
    </BoardContext.Provider>
  );
  const view = await enterRoom(() => render(tree(room)));
  return {
    board,
    provider: transport.providers.at(-1)!,
    edit(elements: BoardElement[]) {
      board.children = elements;
      emitLocalChange(elements);
    },
    moveTo: (id: string) => enterRoom(() => view.rerender(tree(id))),
  };
}

const joinAsGuest = (localCopy: BoardElement[] = []) => join(localCopy, roomId, roomId);

describe('collaborative board sync', () => {
  beforeEach(() => {
    roomId = `room-${roomCount++}`;
    transport.providers.length = 0;
    transport.holdSync = false;
  });

  it('shares edits, deletions and clears', async () => {
    const alice = await join([rect('a')]);
    const bob = await join();
    expect(ids(bob)).toEqual(['a']);

    act(() => alice.edit([rect('a', 5), rect('b')]));
    await flush();
    expect(bob.board.children).toEqual([rect('a', 5), rect('b')]);

    act(() => bob.edit([rect('b')]));
    await flush();
    expect(ids(alice)).toEqual(['b']);

    act(() => alice.edit([]));
    await flush();
    expect(ids(bob)).toEqual([]);
  });

  it('keeps both edits when a remote and a local change land together', async () => {
    const alice = await join([rect('a')]);
    const bob = await join();

    act(() => {
      alice.edit([rect('a'), rect('from-alice')]);
      bob.edit([...bob.board.children, rect('from-bob')]);
    });
    await flush();

    expect(ids(alice).sort()).toEqual(['a', 'from-alice', 'from-bob']);
    expect(ids(bob).sort()).toEqual(['a', 'from-alice', 'from-bob']);
  });

  it('merges offline edits with what others did meanwhile', async () => {
    const alice = await join([rect('a'), rect('b')]);
    const bob = await join();

    alice.provider.online = false;
    act(() => alice.edit([rect('a', 9), rect('b')]));
    act(() => bob.edit([rect('a'), rect('from-bob')]));
    await flush();
    alice.provider.online = true;
    act(() => alice.provider.sync());
    await flush();

    expect(alice.board.children).toEqual([rect('a', 9), rect('from-bob')]);
    expect(bob.board.children).toEqual([rect('a', 9), rect('from-bob')]);
  });

  it('syncs z-order', async () => {
    const alice = await join([rect('a'), rect('b'), rect('c')]);
    const bob = await join();

    act(() => alice.edit([rect('b'), rect('c'), rect('a')]));
    await flush();

    expect(ids(bob)).toEqual(['b', 'c', 'a']);
  });

  it('undo through the board reverts only my own edits', async () => {
    const alice = await join([rect('a'), rect('b')]);
    const bob = await join();

    act(() => alice.edit([rect('a', 7), rect('b')]));
    await flush();
    act(() => bob.edit([rect('a', 7), rect('from-bob')]));
    await flush();
    act(() => alice.board.undo());
    await flush();

    expect(alice.board.children).toEqual([rect('a'), rect('from-bob')]);
    expect(bob.board.children).toEqual([rect('a'), rect('from-bob')]);

    act(() => alice.board.redo());
    await flush();
    expect(bob.board.children).toEqual([rect('a', 7), rect('from-bob')]);
  });

  it('does not push a joiner board into a room before the room has loaded', async () => {
    const alice = await join([rect('shared')]);
    transport.holdSync = true;
    const bob = await join([rect('private')]);
    act(() => bob.edit([rect('private', 1)]));
    act(() => bob.provider.sync());
    await flush();

    expect(ids(bob)).toEqual(['shared']);
    expect(ids(alice)).toEqual(['shared']);
  });

  it('does not refill an emptied room from a joiner board', async () => {
    const alice = await join([rect('a')]);
    act(() => alice.edit([]));
    await flush();

    const bob = await join([rect('private')]);

    expect(ids(alice)).toEqual([]);
    expect(ids(bob)).toEqual([]);
  });

  it('keeps the host board, and what a guest drew, when the guest connects first', async () => {
    const guest = await joinAsGuest();
    act(() => guest.edit([rect('from-guest')]));
    const host = await join([rect('a'), rect('b')]);

    expect(ids(host)).toEqual(['a', 'b', 'from-guest']);
    expect(ids(guest)).toEqual(['a', 'b', 'from-guest']);
  });

  it('still takes the host board after a guest undoes the first drawing', async () => {
    const first = await joinAsGuest();
    const second = await joinAsGuest();
    act(() => first.edit([rect('undone')]));
    await flush();
    act(() => second.edit([rect('undone'), rect('kept')]));
    await flush();
    act(() => first.board.undo());
    const host = await join([rect('a')]);

    expect(ids(host)).toEqual(['a', 'kept']);
  });

  it('never fills a room from the copy a guest kept of it', async () => {
    const guest = await joinAsGuest([rect('old')]);
    expect(ids(guest)).toEqual([]);
  });

  it('does not carry one room into the next', async () => {
    const alice = await join([rect('room-one')]);
    const other = await join([rect('room-two')], `${roomId}-other`);

    await alice.moveTo(`${roomId}-other`);

    expect(ids(alice)).toEqual(['room-two']);
    expect(ids(other)).toEqual(['room-two']);
  });

  it('leaves a room filled by an earlier version alone when a host with an older copy returns', () => {
    const room = new Y.Doc();
    room.getMap('elements').set('a', rect('a', 5));
    room.getMap('meta').set('order', ['a']);
    const host = new BoardDoc();
    Y.applyUpdate(host.ydoc, Y.encodeStateAsUpdate(room));

    host.seedIfNew([rect('a'), rect('deleted')], { themeColorMode: ThemeColorMode.default });

    expect(host.read()).toEqual([rect('a', 5)]);
    expect(host.theme).toBeNull();
  });

  it('adds the host board around what guests did first, without overwriting it', () => {
    const guest = new BoardDoc();
    guest.write([rect('g2'), rect('both', 9), rect('g1')], { themeColorMode: ThemeColorMode.dark });
    const host = new BoardDoc();
    Y.applyUpdate(host.ydoc, Y.encodeStateAsUpdate(guest.ydoc));

    host.seedIfNew([rect('h'), rect('both')], { themeColorMode: ThemeColorMode.default });

    expect(host.read()).toEqual([rect('h'), rect('both', 9), rect('g2'), rect('g1')]);
    expect(host.theme).toEqual({ themeColorMode: ThemeColorMode.dark });
  });

  it('ignores damaged or unsafe content written straight into the room, without deleting it', () => {
    const doc = new BoardDoc();
    const elements = doc.ydoc.getMap('elements');
    const good = rect('good');
    const bad = {
      'no-points': { id: 'no-points', type: 'geometry' },
      'not-an-object': 'text',
      'wrong-id': rect('good'),
      'loose-arrow': { ...rect('loose-arrow'), type: 'arrow-line' },
      'unsafe-image': { ...rect('unsafe-image'), type: 'image', url: 'java\nscript:alert(1)' },
    };
    Object.entries({ good, ...bad }).forEach(([id, element]) => elements.set(id, element));
    doc.ydoc.getMap('meta').set('theme', { themeColorMode: 'nope' });

    for (const order of ['good', 7, ['good', 'good', null, 'missing']]) {
      doc.ydoc.getMap('meta').set('order', order);
      expect(doc.read()).toEqual([good]);
    }
    expect(doc.theme).toBeNull();

    doc.markShown(doc.read());
    doc.write([rect('good', 5)]);
    expect(elements.size).toBe(6);
  });
});
