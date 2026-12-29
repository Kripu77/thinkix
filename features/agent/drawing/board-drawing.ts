import {
  PlaitBoard,
  PlaitHistoryBoard,
  RectangleClient,
  Transforms,
  getRectangleByElements,
  type PlaitElement,
  type Point,
} from '@plait/core';
import { PlaitDrawElement, getArrowLineTextRectangle, type PlaitArrowLine } from '@plait/draw';
import { getBoardThemeMode } from '@thinkix/shared';
import { toHexString } from 'lib0/buffer';
import { digest } from 'lib0/hash/sha256';
import { encodeUtf8 } from 'lib0/string';
import { DrawingParser, MAX_LINES } from 'thinkix-dsl';
import {
  animateElements,
  focusBounds,
  getSafeInsertPosition,
  syncElementsForBoardTheme,
} from '@/features/board/utils';
import { findElement } from '../tools/element-tree';
import type { RunToolOutput } from '../tools/result-types';
import { serializeWithDiagram } from '../tools/serializer';
import { DrawingField } from './drawing-field';
import { layoutDrawing, type PlacedElement } from './layout';

// Boxes glide to a new layout, so leave each glide time to finish before the next one.
const LAYOUT_EVERY_MS = 640;
const REVEAL_BUDGET_MS = 6000;
const REVEAL_STEP_MS = { min: 60, max: 150 };
const FOLLOW_MS = 800;
// Below this, the words on a drawing are too small to read.
const READABLE_ZOOM = 0.75;
const VIEW_MARGIN = 96;
const EDGE = 48;
// 48 bits: two ids of a 400 shape drawing match once in billions of drawings.
const ID_HEX_DIGITS = 12;
const EMPTY_AREA = { width: 420, height: 240 };

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const isSame = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

const isLine = ({ element }: PlacedElement) => element.type === 'arrow-line';

/** Mind map topics have no place of their own, because the map lays itself out. */
function getRect({ element: { points = [] } }: PlacedElement): RectangleClient | undefined {
  return points.length > 1 ? RectangleClient.getRectangleByPoints(points) : undefined;
}

function contains(outer: RectangleClient, inner: RectangleClient): boolean {
  return (
    inner.x >= outer.x + EDGE &&
    inner.y >= outer.y + EDGE &&
    inner.x + inner.width <= outer.x + outer.width - EDGE &&
    inner.y + inner.height <= outer.y + outer.height - EDGE
  );
}

/** Draws a board-language drawing onto the board while the model is still writing it. */
export class BoardDrawing {
  private parser = new DrawingParser();
  private origin: Point;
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
  private view?: RectangleClient;

  constructor(readonly board: PlaitBoard, private toolCallId: string) {
    this.origin = getSafeInsertPosition(board);
    this.firstIndex = board.children.length;
    if (!PlaitBoard.getHost(board)) return;

    const area = { x: this.origin[0], y: this.origin[1], ...EMPTY_AREA };
    this.field = new DrawingField(board, area);
    this.view = focusBounds(board, area, FOLLOW_MS, 1);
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
      this.returnToStart();
    } finally {
      this.stop();
    }

    const elements = this.getElements();
    if (elements.length === 0) {
      const text = '[error] Nothing was drawn. Start with flow, sequence, mind or notes.';
      return { type: 'run-result', exitCode: 1, text, summary: 'Nothing was drawn' };
    }

    const lines = serializeWithDiagram(elements.filter(({ type }) => type !== 'arrow-line'), this.board.children);
    if (this.parser.isTooLong) lines.push(`[warning] Only the first ${MAX_LINES} lines were drawn.`);
    const title = this.getTitle();
    const summary = title ? `Drew “${title}”` : 'Drew on the board';
    return { type: 'run-result', exitCode: 0, text: lines.join('\n'), summary, elementIds: elements.map(({ id }) => id) };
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

  // The same drawing read again after a reload gets the same ids, so it finds the shapes it already put down.
  private idOf = (key: string) => {
    const hash = toHexString(digest(encodeUtf8(`${this.toolCallId}/${key}`)));
    return parseInt(hash.slice(0, ID_HEX_DIGITS), 16).toString(36);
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
          const next = this.pickNext(waiting);
          if (this.moveTo(next, waiting)) await sleep(FOLLOW_MS * 0.6);
          if (this.isStopped) return;
          this.add(next);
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

  /** Finishes the part of the drawing in view before moving on to the next part. */
  private pickNext(waiting: PlacedElement[]): PlacedElement {
    if (!this.view || !this.isFollowing) return waiting[0];
    const waitingIds = new Set(waiting.map(({ element }) => element.id));
    const isReady = ({ element }: PlacedElement) =>
      [element.source, element.target].every((end) => !end?.boundId || !waitingIds.has(end.boundId));
    const isInView = (item: PlacedElement) => {
      const rect = getRect(item);
      if (!rect) return false;
      return item.isBackground ? RectangleClient.isHit(this.view!, rect) : contains(this.view!, rect);
    };
    return waiting.find((item) => isInView(item) && isReady(item)) ?? waiting[0];
  }

  /** Moves the camera when the next shape is out of view, to show as many of the coming ones as stay readable. */
  private moveTo(next: PlacedElement, waiting: PlacedElement[]): boolean {
    const rect = getRect(next);
    if (!this.view || !this.isFollowing || !rect || next.isBackground || isLine(next)) return false;
    if (contains(this.view, rect)) return false;

    let part = rect;
    for (const item of waiting) {
      const other = getRect(item);
      if (!other || item.isBackground || isLine(item)) continue;
      const wider = RectangleClient.getBoundingRectangle([part, other]);
      if (this.isReadable(wider)) part = wider;
    }
    this.view = focusBounds(this.board, part, FOLLOW_MS, 1);
    return true;
  }

  /** A drawing too big to read at once ends where it begins. */
  private returnToStart() {
    if (!this.view || !this.isFollowing) return;
    const whole = getRectangleByElements(this.board, this.getElements(), true);
    if (this.isReadable(whole)) return;
    const limit = this.getReadableSize();
    const width = Math.min(whole.width, limit.width);
    const height = Math.min(whole.height, limit.height);
    const root = this.placed.find(({ element }) => element.type === 'mindmap')?.element.points?.[0];
    const y = root ? root[1] - height / 2 : whole.y;
    this.view = focusBounds(this.board, { x: whole.x, y, width, height }, FOLLOW_MS, 1);
  }

  private getReadableSize() {
    const { width, height } = PlaitBoard.getBoardContainer(this.board).getBoundingClientRect();
    return { width: width / READABLE_ZOOM - VIEW_MARGIN * 2, height: height / READABLE_ZOOM - VIEW_MARGIN * 2 };
  }

  private isReadable({ width, height }: RectangleClient): boolean {
    const limit = this.getReadableSize();
    return width <= limit.width && height <= limit.height;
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

    for (const { key, element, isBackground } of this.placed) {
      const existing = !this.written.has(key) && findElement(this.board.children, element.id);
      if (!existing) continue;
      this.written.set(key, existing.element);
      this.firstIndex = Math.min(this.firstIndex, existing.path[0]);
      if (isBackground) this.backgroundCount += 1;
    }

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
        this.field?.land(item.key, this.getArrowLabels());
        if (!getRect(item)) this.followTopic(item.element);
      });
    });
  }

  private followTopic(element: PlaitElement) {
    if (!this.view || !this.isFollowing) return;
    const rect = getRectangleByElements(this.board, [element], false);
    if (!contains(this.view, rect)) this.view = focusBounds(this.board, rect, FOLLOW_MS, 1);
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

  private getArrowLabels(): RectangleClient[] {
    return this.getElements()
      .filter((element): element is PlaitArrowLine => PlaitDrawElement.isArrowLine(element) && element.texts.length > 0)
      .map((arrow) => getArrowLineTextRectangle(this.board, arrow, 0));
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
      this.field?.follow(bounds, rects, landed, this.getArrowLabels());
      if (this.isFollowing && this.isReadable(bounds)) this.view = focusBounds(this.board, bounds, FOLLOW_MS, 1);
    });
  }
}
