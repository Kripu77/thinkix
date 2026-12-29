import {
  PlaitBoard,
  PlaitHistoryBoard,
  RectangleClient,
  Transforms,
  getRectangleByElements,
  idCreator,
  type PlaitElement,
  type Point,
} from '@plait/core';
import { getBoardThemeMode } from '@thinkix/shared';
import { DrawingParser, MAX_LINES } from 'thinkix-dsl';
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

// Boxes glide to a new layout, so leave each glide time to finish before the next one.
const LAYOUT_EVERY_MS = 640;
const REVEAL_BUDGET_MS = 4500;
const REVEAL_STEP_MS = { min: 45, max: 150 };
const FOLLOW_MS = 800;
const EMPTY_AREA = { width: 420, height: 240 };

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const isSame = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Draws a board-language drawing onto the board while the model is still writing it. */
export class BoardDrawing {
  private parser = new DrawingParser();
  private origin: Point;
  private ids = new Map<string, string>();
  private written = new Map<string, PlaitElement>();
  private backgroundCount = 0;
  private firstIndex: number;
  private placed: PlacedElement[] = [];
  private isStale = false;
  private isFinished = false;
  private isStopped = false;
  private laidOutAt = -Infinity;
  private running?: Promise<void>;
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
    if (this.isStopped || !this.parser.read(text)) return;
    // A failed layout is reported by finish.
    this.start().catch(() => undefined);
  }

  /** Resolves once everything is on the board, or with nothing when it was stopped first. */
  async finish(text: string): Promise<RunToolOutput | undefined> {
    this.parser.read(text, true);
    this.isFinished = true;
    try {
      await this.start();
      if (this.isStopped) return undefined;
    } finally {
      this.stop();
    }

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
    this.isStopped = true;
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

  private start(): Promise<void> {
    this.isStale = true;
    this.running ??= this.run();
    return this.running;
  }

  /** Puts things on the board one at a time, however quickly the text arrives. */
  private async run() {
    try {
      while (!this.isStopped) {
        const waitForLayout = this.laidOutAt + LAYOUT_EVERY_MS - performance.now();
        if (this.isStale && (this.isFinished || waitForLayout <= 0)) await this.layOut();
        if (this.isStopped) return;

        const waiting = this.placed.filter(({ key, isLoose }) => !this.written.has(key) && (this.isFinished || !isLoose));
        if (waiting.length > 0) {
          this.add(waiting[0]);
          await sleep(Math.min(Math.max(REVEAL_BUDGET_MS / waiting.length, REVEAL_STEP_MS.min), REVEAL_STEP_MS.max));
        } else if (this.isStale) {
          await sleep(Math.max(waitForLayout, 0));
        } else {
          return;
        }
      }
    } finally {
      this.running = undefined;
    }
  }

  private async layOut() {
    this.isStale = false;
    const placed = await layoutDrawing(this.board, this.parser.blocks, this.origin, this.idOf);
    if (this.isStopped) return;
    this.laidOutAt = performance.now();
    const themed = syncElementsForBoardTheme(
      placed.map(({ element }) => element),
      getBoardThemeMode(this.board.theme),
    );
    this.placed = placed.map((item, index) => ({ ...item, element: themed[index] }));

    const moved: { element: PlaitElement; from?: Point[] }[] = [];
    PlaitHistoryBoard.withMerging(this.board, () => {
      for (const { key, element } of this.placed) {
        const previous = this.written.get(key);
        if (!previous || isSame(previous, element)) continue;
        if (this.update(previous, element)) moved.push({ element, from: previous.points });
        this.written.set(key, element);
      }
      this.removeReplaced(new Set(this.placed.map(({ key }) => key)));
    });
    if (PlaitBoard.getHost(this.board)) this.showLayout(moved);
  }

  private add(item: PlacedElement) {
    // The whole drawing is one step to undo.
    const method = this.written.size === 0 ? 'withNewBatch' : 'withMerging';
    this.written.set(item.key, item.element);
    PlaitHistoryBoard[method](this.board, () => {
      if (!this.insert(item, item.element) || !PlaitBoard.getHost(this.board)) return;
      requestAnimationFrame(() => {
        animateElements([item.element], []);
        this.field?.land(item.key);
      });
    });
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

  private showLayout(moved: { element: PlaitElement; from?: Point[] }[]) {
    const shapes = this.placed.filter(({ element }) => element.type !== 'arrow-line' && element.points?.length === 2);
    const rects = new Map(shapes.map(({ key, element }) => [key, RectangleClient.getRectangleByPoints(element.points!)]));
    const landed = new Set(this.written.keys());
    requestAnimationFrame(() => {
      if (!PlaitBoard.getHost(this.board)) return;
      animateElements([], moved);
      const elements = this.placed.map(({ element }) => element);
      const corners = elements.flatMap(({ points = [] }) => points);
      const area = corners.length > 1 ? RectangleClient.getRectangleByPoints(corners) : undefined;
      if (!area) return;
      const mounted = this.getElements();
      // Mind maps lay themselves out, so only the board knows how big they are.
      const bounds = mounted.length > 0
        ? RectangleClient.getBoundingRectangle([area, getRectangleByElements(this.board, mounted, true)])
        : area;
      this.field?.follow(bounds, rects, landed);
      if (this.isFollowing) focusBounds(this.board, bounds, FOLLOW_MS);
    });
  }
}
