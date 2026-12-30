import * as Y from 'yjs';
import type { PlaitBoard, PlaitTheme } from '@plait/core';
import { getBoardThemeMode, hasUnsafeUrl, isBoardThemeMode, isTopLevelElement } from '@thinkix/shared';
import type { BoardElement } from './types';

const LOCAL_ORIGIN = Symbol('local');

export function isSameElement(a: BoardElement | undefined, b: BoardElement): boolean {
  return a === b || JSON.stringify(a) === JSON.stringify(b);
}

function isSafe(id: string, element: unknown): element is BoardElement {
  try {
    return isTopLevelElement(element) && element.id === id && !hasUnsafeUrl(element);
  } catch {
    return false;
  }
}

interface Shown {
  elements: BoardElement[];
  theme?: PlaitTheme;
}

export class BoardDoc {
  readonly ydoc = new Y.Doc();
  private readonly elements = this.ydoc.getMap<BoardElement>('elements');
  private readonly meta = this.ydoc.getMap<unknown>('meta');
  readonly undoManager = new Y.UndoManager([this.elements, this.meta], {
    trackedOrigins: new Set([LOCAL_ORIGIN]),
    captureTimeout: Infinity,
  });
  shown: Shown = { elements: [] };
  private board: PlaitBoard | null = null;
  private lastAction: { undos?: unknown[]; step?: unknown } = {};

  static from(...updates: Uint8Array[]): BoardDoc {
    const doc = new BoardDoc();
    // An undo manager keeps deleted pictures in the document.
    doc.undoManager.destroy();
    updates.forEach((update) => doc.receive(update));
    return doc;
  }

  receive(update: Uint8Array): void {
    Y.applyUpdate(this.ydoc, update);
  }

  encode(): Uint8Array {
    return Y.encodeStateAsUpdate(this.ydoc);
  }

  get name(): string | undefined {
    const name = this.meta.get('name');
    return typeof name === 'string' ? name : undefined;
  }

  set name(name: string) {
    this.meta.set('name', name);
  }

  get theme(): PlaitTheme | null {
    const theme = this.meta.get('theme') as PlaitTheme | undefined;
    return isBoardThemeMode(theme?.themeColorMode) ? theme! : null;
  }

  // Anyone with the room link can write to it.
  read(): BoardElement[] {
    const order = this.meta.get('order');
    const ids = new Set<string>([...(Array.isArray(order) ? order : []), ...this.elements.keys()]);
    return [...ids].flatMap((id) => {
      const element = this.elements.get(id);
      return isSafe(id, element) ? element : [];
    });
  }

  get isSeeded(): boolean {
    return this.meta.has('isSeeded');
  }

  get isEmpty(): boolean {
    return this.elements.size === 0 && !this.meta.has('order');
  }

  seedIfNew(elements: BoardElement[], theme: PlaitTheme): void {
    if (this.isSeeded) return;
    const order = new Set([...elements, ...this.read()].map(({ id }) => id));
    this.ydoc.transact(() => {
      for (const element of elements) {
        if (!this.elements.has(element.id)) this.elements.set(element.id, element);
      }
      this.meta.set('order', [...order]);
      if (!this.theme) this.meta.set('theme', theme);
      this.meta.set('isSeeded', true);
    });
  }

  write(next: BoardElement[], theme?: PlaitTheme): void {
    const previous = new Map(this.shown.elements.map((element) => [element.id, element]));
    const order = [...new Set(next.map(({ id }) => id))];
    const kept = new Set(order);
    const isNewTheme = theme !== undefined && getBoardThemeMode(theme) !== getBoardThemeMode(this.shown.theme);
    this.markShown(next, theme);
    if (isNewTheme || this.isNewAction()) this.undoManager.stopCapturing();

    this.ydoc.transact(() => {
      for (const element of next) {
        if (!isSameElement(previous.get(element.id), element)) this.elements.set(element.id, element);
      }
      for (const id of previous.keys()) {
        if (!kept.has(id)) this.elements.delete(id);
      }
      if (order.join() !== [...previous.keys()].join()) this.meta.set('order', order);
      if (isNewTheme) this.meta.set('theme', theme);
    }, LOCAL_ORIGIN);
  }

  private isNewAction(): boolean {
    const undos = this.board?.history.undos;
    const step = undos?.at(-1);
    const isNew = undos !== this.lastAction.undos || step !== this.lastAction.step;
    this.lastAction = { undos, step };
    return isNew;
  }

  markShown(elements: BoardElement[], theme = this.shown.theme): void {
    this.shown = { elements, theme };
  }

  onRemoteChange(callback: () => void): () => void {
    const handler = ({ origin, changed }: Y.Transaction) => {
      if (origin !== LOCAL_ORIGIN && changed.size > 0) callback();
    };
    this.ydoc.on('afterTransaction', handler);
    return () => this.ydoc.off('afterTransaction', handler);
  }

  // Plait's own history replays by path, which others may have moved.
  takeOverHistory(board: PlaitBoard): () => void {
    const { undo, redo } = board;
    this.board = board;
    board.undo = () => void this.undoManager.undo();
    board.redo = () => void this.undoManager.redo();
    return () => Object.assign(board, { undo, redo, history: { undos: [], redos: [] } });
  }
}
