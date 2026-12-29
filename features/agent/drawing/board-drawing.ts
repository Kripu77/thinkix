import {
  PlaitBoard,
  PlaitHistoryBoard,
  Transforms,
  getRectangleByElements,
  idCreator,
  type PlaitElement,
  type Point,
} from '@plait/core';
import { getBoardThemeMode } from '@thinkix/shared';
import {
  animateElements,
  focusAndRevealElements,
  focusBounds,
  getSafeInsertPosition,
  syncElementsForBoardTheme,
} from '@/features/board/utils';
import { pluralize } from '../tools/commands/command';
import { findElement } from '../tools/element-tree';
import type { RunToolOutput } from '../tools/result-types';
import { serializeWithDiagram } from '../tools/serializer';
import { DrawingField } from './drawing-field';
import { layoutDrawing, type PlacedElement } from './layout';
import { DrawingParser, MAX_LINES } from './parse';

const TICK_MS = 48;
const EMPTY_AREA = { width: 420, height: 240 };

const isSame = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Draws a board-language drawing onto the board while the model is still writing it. */
export class BoardDrawing {
  private parser = new DrawingParser();
  private origin: Point;
  private ids = new Map<string, string>();
  private written = new Map<string, PlaitElement>();
  private backgroundCount = 0;
  private firstIndex: number;
  private timer?: ReturnType<typeof setTimeout>;
  private field?: DrawingField;
  private isFollowing = true;
  private startedAt = performance.now();

  constructor(readonly board: PlaitBoard) {
    this.origin = getSafeInsertPosition(board);
    this.firstIndex = board.children.length;
    if (!PlaitBoard.getHost(board)) return;

    const area = { x: this.origin[0], y: this.origin[1], ...EMPTY_AREA };
    this.field = new DrawingField(board, area);
    focusBounds(board, area);
    const container = PlaitBoard.getBoardContainer(board);
    container.addEventListener('wheel', this.stopFollowing, { passive: true });
    container.addEventListener('pointerdown', this.stopFollowing);
  }

  /** `text` is everything written so far. */
  read(text: string) {
    if (this.parser.read(text)) this.timer ??= setTimeout(() => this.draw(), TICK_MS);
  }

  finish(text: string): RunToolOutput {
    this.parser.read(text, true);
    this.draw();
    this.stop();

    const elements = this.getElements();
    if (elements.length === 0) return this.report(1, '[error] Nothing was drawn. Start with flow, sequence, mind or notes.');

    const lines = serializeWithDiagram(elements.filter(({ type }) => type !== 'arrow-line'), this.board.children);
    if (this.parser.isTooLong) lines.push(`[warning] Only the first ${MAX_LINES} lines were drawn.`);
    return this.report(0, lines.join('\n'), `Drew ${this.getTitle() ?? pluralize(elements.length, 'element')}`);
  }

  reveal() {
    focusAndRevealElements(this.board, this.getElements());
  }

  private getElements(): PlaitElement[] {
    return [...this.written.values()].flatMap(({ id }) => findElement(this.board.children, id)?.element ?? []);
  }

  private getTitle(): string | undefined {
    for (const block of this.parser.blocks) {
      if (block.kind === 'title') return block.text;
      if (block.kind === 'mind') return block.topics[0]?.text;
    }
  }

  private report(exitCode: number, text: string, summary = text): RunToolOutput {
    const durationMs = performance.now() - this.startedAt;
    return { type: 'run-result', kind: exitCode ? 'error' : 'element-mutate', exitCode, text, summary, durationMs };
  }

  /** Keeps what is already on the board, for a reply that was stopped or failed. */
  stop() {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.field?.stop();
    this.field = undefined;
    if (!PlaitBoard.getHost(this.board)) return;
    const container = PlaitBoard.getBoardContainer(this.board);
    container.removeEventListener('wheel', this.stopFollowing);
    container.removeEventListener('pointerdown', this.stopFollowing);
  }

  private stopFollowing = () => {
    this.isFollowing = false;
  };

  private idOf = (key: string): string => {
    const id = this.ids.get(key) ?? idCreator();
    this.ids.set(key, id);
    return id;
  };

  private draw() {
    clearTimeout(this.timer);
    this.timer = undefined;
    const placed = layoutDrawing(this.board, this.parser.blocks, this.origin, this.idOf);
    const themed = syncElementsForBoardTheme(
      placed.map(({ element }) => element),
      getBoardThemeMode(this.board.theme),
    );

    const isFirst = this.written.size === 0;
    const added: PlaitElement[] = [];
    const moved: { element: PlaitElement; from?: Point }[] = [];
    // The whole drawing is one step to undo.
    PlaitHistoryBoard[isFirst ? 'withNewBatch' : 'withMerging'](this.board, () => {
      placed.forEach((item, index) => {
        const element = themed[index];
        const previous = this.written.get(item.key);
        if (!previous) {
          if (this.insert(item, element)) added.push(element);
        } else if (!isSame(previous, element) && this.update(previous, element)) {
          moved.push({ element, from: previous.points?.[0] });
        }
        this.written.set(item.key, element);
      });
      this.removeReplaced(new Set(placed.map(({ key }) => key)));
    });
    if (PlaitBoard.getHost(this.board)) this.show(added, moved);
  }

  /** A box named by an arrow can turn out to be a group, which is drawn differently. */
  private removeReplaced(keys: Set<string>) {
    for (const [key, { id }] of this.written) {
      if (keys.has(key)) continue;
      const match = findElement(this.board.children, id);
      if (match) Transforms.removeNode(this.board, match.path);
      this.written.delete(key);
    }
  }

  private insert({ isBackground, parentKey }: PlacedElement, element: PlaitElement): boolean {
    const { children } = this.board;
    if (parentKey) {
      const parent = findElement(children, this.idOf(parentKey));
      if (parent) Transforms.insertNode(this.board, element, [...parent.path, parent.element.children?.length ?? 0]);
      return Boolean(parent);
    }
    const index = isBackground ? Math.min(this.firstIndex + this.backgroundCount++, children.length) : children.length;
    Transforms.insertNode(this.board, element, [index]);
    return true;
  }

  private update(previous: PlaitElement, next: PlaitElement): boolean {
    const match = findElement(this.board.children, next.id);
    // Someone deleted or moved it while the drawing was being written, so it is theirs now.
    if (!match || !isSame(match.element.points, previous.points)) return false;
    const changes = Object.entries(next).filter(([name, value]) => name !== 'children' && !isSame(value, previous[name]));
    Transforms.setNode(this.board, Object.fromEntries(changes), match.path);
    return true;
  }

  private show(added: PlaitElement[], moved: { element: PlaitElement; from?: Point }[]) {
    requestAnimationFrame(() => {
      const mounted = this.getElements();
      if (mounted.length === 0 || !PlaitBoard.getHost(this.board)) return;

      animateElements(added, moved);
      const rectOf = (element: PlaitElement) => getRectangleByElements(this.board, [element], false);
      const bounds = getRectangleByElements(this.board, mounted, true);
      const newest = added.findLast(({ id }) => mounted.some((element) => element.id === id));
      this.field?.follow(bounds, mounted.filter(({ type }) => type !== 'arrow-line').map(rectOf), newest && rectOf(newest));
      if (this.isFollowing) focusBounds(this.board, bounds);
    });
  }
}
