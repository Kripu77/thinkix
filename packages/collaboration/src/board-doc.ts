import * as Y from 'yjs';
import type { PlaitBoard, PlaitTheme } from '@plait/core';
import { hasUnsafeUrl, isBoardThemeMode, isTopLevelElement } from '@thinkix/shared';
import type { BoardElement } from './types';

const LOCAL_ORIGIN = Symbol('local');

export function isSameElement(a: BoardElement | undefined, b: BoardElement): boolean {
  return a === b || JSON.stringify(a) === JSON.stringify(b);
}

export class BoardDoc {
  readonly ydoc = new Y.Doc();
  private readonly elements = this.ydoc.getMap<BoardElement>('elements');
  private readonly meta = this.ydoc.getMap<unknown>('meta');
  // Outside the undo scope, or a guest's undo would close the room to its host.
  private readonly sharing = this.ydoc.getMap<true>('sharing');
  readonly undoManager = new Y.UndoManager([this.elements, this.meta], {
    trackedOrigins: new Set([LOCAL_ORIGIN]),
  });
  private boardElements: BoardElement[] = [];

  get theme(): PlaitTheme | null {
    const theme = this.meta.get('theme') as PlaitTheme | undefined;
    return isBoardThemeMode(theme?.themeColorMode) ? theme! : null;
  }

  // Anyone with the room link can write to it, so its content is checked like an opened file.
  read(): BoardElement[] {
    const order = this.meta.get('order');
    const ids = new Set<string>([...(Array.isArray(order) ? order : []), ...this.elements.keys()]);
    return [...ids].flatMap((id) => {
      const element = this.elements.get(id);
      const isSafe = isTopLevelElement(element) && element.id === id && !hasUnsafeUrl(element);
      return isSafe ? element : [];
    });
  }

  private get isUntouched(): boolean {
    return this.elements.size === 0 && !this.meta.has('order');
  }

  // Rooms from earlier versions carry neither mark, and count as filled.
  private get isOpenForHost(): boolean {
    return !this.sharing.has('isSeeded') && (this.isUntouched || this.sharing.has('isAwaitingHost'));
  }

  seedIfNew(elements: BoardElement[], theme: PlaitTheme): void {
    if (!this.isOpenForHost) return;
    const order = new Set([...elements, ...this.read()].map(({ id }) => id));
    this.ydoc.transact(() => {
      for (const element of elements) {
        if (!this.elements.has(element.id)) this.elements.set(element.id, element);
      }
      this.meta.set('order', [...order]);
      if (!this.theme) this.meta.set('theme', theme);
      this.sharing.set('isSeeded', true);
    });
  }

  // Diffs against what the board last showed, so edits by others that it has not seen survive.
  write(next: BoardElement[], theme?: PlaitTheme): void {
    const previous = new Map(this.boardElements.map((element) => [element.id, element]));
    const order = [...new Set(next.map(({ id }) => id))];
    const kept = new Set(order);

    this.ydoc.transact(() => {
      // The host fills the room before writing, so a first write here is a guest's.
      if (this.isUntouched) this.sharing.set('isAwaitingHost', true);
      for (const element of next) {
        if (!isSameElement(previous.get(element.id), element)) this.elements.set(element.id, element);
      }
      for (const id of previous.keys()) {
        if (!kept.has(id)) this.elements.delete(id);
      }
      if (order.join() !== [...previous.keys()].join()) this.meta.set('order', order);
      if (theme) this.meta.set('theme', theme);
    }, LOCAL_ORIGIN);

    this.boardElements = next;
  }

  markShown(elements: BoardElement[]): void {
    this.boardElements = elements;
  }

  onRemoteChange(callback: () => void): () => void {
    const handler = ({ origin, changed }: Y.Transaction) => {
      if (origin !== LOCAL_ORIGIN && changed.size > 0) callback();
    };
    this.ydoc.on('afterTransaction', handler);
    return () => this.ydoc.off('afterTransaction', handler);
  }

  // Plait's own history replays by path, which would hit elements others have since moved.
  takeOverHistory(board: PlaitBoard): () => void {
    const { undo, redo } = board;
    board.undo = () => void this.undoManager.undo();
    board.redo = () => void this.undoManager.redo();
    // The board's own steps do not know what others changed meanwhile.
    return () => Object.assign(board, { undo, redo, history: { undos: [], redos: [] } });
  }
}
