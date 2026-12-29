import { IS_TEXT_EDITABLE, NS, PlaitBoard, Transforms, createG } from '@plait/core';
import { getFrameRect, sortFrames, type Frame, type Point } from '@thinkix/frames';
import { renameFrame } from './rename-frame';

/** In screen pixels, at any zoom. */
export const FRAME_NAME_HEIGHT = 28;
const MIN_WIDTH = 56;
const FIELD_WIDTH = 210;
const MAX_LENGTH = 60;

const numbers = new WeakMap<PlaitBoard['children'], Map<string, number>>();

function getFrameNumber(board: PlaitBoard, frameId: string): number | undefined {
  const known = numbers.get(board.children) ?? new Map(sortFrames(board.children).map(({ id }, index) => [id, index + 1]));
  numbers.set(board.children, known);
  return known.get(frameId);
}

/** The number and name above a frame. They sit above the drawing, so a frame close by never hides them. */
export class FrameName {
  private readonly group = createG();
  private readonly box = document.createElementNS(NS, 'foreignObject');
  private readonly label = document.createElement('div');
  private readonly number = document.createElement('span');
  private readonly text = document.createElement('span');
  private field: HTMLInputElement | null = null;
  private width = 0;

  constructor(
    private readonly board: PlaitBoard,
    private frame: Frame,
  ) {
    this.group.classList.add('frame-name', 'pointer-events-none');
    this.box.setAttribute('y', `${-FRAME_NAME_HEIGHT}`);
    this.box.setAttribute('height', `${FRAME_NAME_HEIGHT}`);
    this.box.classList.add('overflow-visible');
    this.label.className =
      'flex h-full w-fit max-w-full items-center gap-1.5 pr-1.5 text-sm font-medium whitespace-nowrap text-muted-foreground transition-colors duration-150 select-none data-selected:text-foreground';
    this.number.className = 'tabular-nums opacity-70';
    this.text.className = 'truncate';
    this.label.append(this.number, this.text);
    this.box.append(this.label);
    this.group.append(this.box);
    PlaitBoard.getElementUpperHost(board).append(this.group);
  }

  update(frame: Frame, isSelected: boolean): void {
    this.frame = frame;
    const { zoom } = this.board.viewport;
    const { x, y, width } = getFrameRect(frame);
    this.width = Math.max(width * zoom, MIN_WIDTH);
    this.group.setAttribute('transform', `translate(${x} ${y}) scale(${1 / zoom})`);
    this.box.setAttribute('width', `${this.field ? Math.max(this.width, FIELD_WIDTH) : this.width}`);
    this.number.textContent = `${getFrameNumber(this.board, frame.id) ?? ''}`;
    if (this.text.textContent !== frame.name) this.text.textContent = frame.name;
    this.label.toggleAttribute('data-selected', isSelected);
  }

  isHit([pointX, pointY]: Point): boolean {
    const { zoom } = this.board.viewport;
    const { x, y } = getFrameRect(this.frame);
    const left = (pointX - x) * zoom;
    const top = (pointY - y) * zoom;
    return top <= 0 && top >= -FRAME_NAME_HEIGHT && left >= 0 && left <= Math.min(this.label.offsetWidth, this.width);
  }

  edit(): void {
    if (this.field) return;
    const field = document.createElement('input');
    this.field = field;
    field.defaultValue = this.frame.name;
    field.maxLength = MAX_LENGTH;
    field.autocomplete = 'off';
    field.setAttribute('aria-label', 'Frame name');
    field.className =
      'pointer-events-auto block h-6.5 rounded-sm bg-popover px-2 text-sm text-popover-foreground shadow-menu outline-2 outline-ring select-text';
    field.style.width = `${FIELD_WIDTH}px`;
    field.addEventListener('blur', () => this.finish(true));
    field.addEventListener('keydown', (event) => {
      if (event.isComposing || !['Enter', 'Escape'].includes(event.key)) return;
      event.stopPropagation();
      this.finish(event.key === 'Enter');
      this.select();
    });
    for (const type of ['pointerdown', 'pointerup', 'dblclick']) {
      field.addEventListener(type, (event) => event.stopPropagation());
    }

    // Keeps Plait from taking the keys, and hides the selection bar.
    IS_TEXT_EDITABLE.set(this.board, true);
    this.label.replaceWith(field);
    this.box.setAttribute('width', `${Math.max(this.width, FIELD_WIDTH)}`);
    field.focus({ preventScroll: true });
    field.select();
    this.select();
  }

  destroy(): void {
    this.finish(false);
    this.group.remove();
  }

  private finish(isKept: boolean): void {
    const { field } = this;
    if (!field) return;
    // Removing the field blurs it, which comes back here.
    this.field = null;
    field.replaceWith(this.label);
    this.box.setAttribute('width', `${this.width}`);
    IS_TEXT_EDITABLE.set(this.board, false);
    if (isKept) renameFrame(this.board, this.frame.id, field);
  }

  private select(): void {
    // Plait's own lookup by id still holds the element as it was before the rename.
    const element = this.board.children.find(({ id }) => id === this.frame.id);
    if (element) Transforms.addSelectionWithTemporaryElements(this.board, [element]);
  }
}
