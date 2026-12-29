import { createG, NS, PlaitBoard, RectangleClient } from '@plait/core';
import { DEFAULT_FONT_FAMILY, getElementSize } from '@plait/common';
import {
  DrawTransforms,
  GeometryComponent,
  GeometryShapeGenerator,
  SingleTextGenerator,
  type PlaitGeometry,
} from '@plait/draw';
import { getBoardThemeMode } from '@thinkix/shared';
import { STICKY_COLORS } from '@/shared/constants';
import { STICKY_PADDING, type StickyNote } from '../utils/sticky-note';
import { resolveTextInkForFill } from '../utils/theme-elements';
import { isHanddrawn } from './handdrawn-mode';

const SHADOW_SPREAD = 12;
const CORNER_LIFT = 5;
const PLAIT_FONT_SIZE = 14;
const MIN_TEXT_SCALE = 0.1;
const PALETTE_STROKES = Object.values(STICKY_COLORS).map(({ stroke }) => stroke.toLowerCase());

function append(parent: Element, name: string, attributes: Record<string, string | number>): Element {
  const node = document.createElementNS(NS, name);
  Object.entries(attributes).forEach(([key, value]) => node.setAttribute(key, String(value)));
  return parent.appendChild(node);
}

/** Plain shapes rather than a filter, which exports and other SVG editors drop. */
export function drawStickyPaper(
  { x, y, width, height }: RectangleClient,
  fill: string,
  id: string,
  cornerLift = CORNER_LIFT,
): SVGGElement {
  const g = createG();
  const [right, bottom] = [x + width, y + height];
  const lift = Math.min(cornerLift, width / 10, height / 10);

  for (let inset = 0; inset < SHADOW_SPREAD; inset++) {
    append(g, 'rect', {
      x: x + inset - 5,
      y: y + inset + 1,
      width: Math.max(0, width - inset * 2 + 10),
      height: Math.max(0, height - inset * 2 + 10),
      rx: SHADOW_SPREAD - inset,
      fill: '#0f172a',
      'fill-opacity': 0.022,
    });
  }

  const paper = `M${x} ${y}H${right}V${bottom - lift}Q${right - width / 4} ${bottom} ${right - width / 2} ${bottom}H${x}Z`;
  const shadeId = `sticky-shade-${id.replace(/\W/g, '_')}`;
  const shade = append(g, 'linearGradient', { id: shadeId, x1: 0, y1: 0, x2: 0.25, y2: 1 });
  append(shade, 'stop', { offset: 0, 'stop-color': '#ffffff', 'stop-opacity': 0.16 });
  append(shade, 'stop', { offset: 0.45, 'stop-color': '#ffffff', 'stop-opacity': 0 });
  append(shade, 'stop', { offset: 0.45, 'stop-color': '#000000', 'stop-opacity': 0 });
  append(shade, 'stop', { offset: 1, 'stop-color': '#000000', 'stop-opacity': 0.045 });
  append(g, 'path', { d: paper, fill });
  append(g, 'path', { d: paper, fill: `url(#${shadeId})` });
  return g;
}

/** A pattern or an empty fill shows the board through, so the note has no paper. */
function getPaperFill({ fill, fillStyle = 'solid' }: PlaitGeometry & { fillStyle?: string }): string | undefined {
  return fill !== 'none' && fillStyle === 'solid' ? fill : undefined;
}

class StickyShapeGenerator extends GeometryShapeGenerator {
  draw(element: PlaitGeometry, data: never): SVGGElement | undefined {
    const fill = getPaperFill(element);
    if (!fill) return super.draw(element, data);

    const { strokeColor } = element;
    const hasChosenOutline = Boolean(strokeColor) && !PALETTE_STROKES.includes(String(strokeColor).toLowerCase());
    const hasOutline = hasChosenOutline || isHanddrawn(this.board);
    const note = RectangleClient.getRectangleByPoints(element.points);
    const paper = drawStickyPaper(note, fill, element.id, hasOutline ? 0 : CORNER_LIFT);
    const outline = hasOutline && super.draw({ ...element, fill: 'none' }, data);
    if (outline) paper.append(outline);
    return paper;
  }
}

/** Text that outgrows its note is scaled down until it fits. */
function fitText(board: PlaitBoard, element: StickyNote): { rectangle: RectangleClient; scale: number } {
  const note = RectangleClient.getRectangleByPoints(element.points);
  const [centerX, centerY] = RectangleClient.getCenterPoint(note);
  const padding = Math.min(STICKY_PADDING, note.width / 10, note.height / 10);
  const room = { width: note.width - padding * 2, height: note.height - padding * 2 };
  const font = { fontSize: PLAIT_FONT_SIZE, fontFamily: DEFAULT_FONT_FAMILY };
  const measure = (scale: number) => getElementSize(board, element.text, font, room.width / scale).height;

  let scale = 1;
  let height = measure(scale);
  while (height * scale > room.height && scale > MIN_TEXT_SCALE) {
    scale *= 0.95;
    height = measure(scale);
  }

  const width = room.width / scale;
  return { rectangle: { x: centerX - width / 2, y: centerY - height / 2, width, height }, scale };
}

class StickyTextGenerator extends SingleTextGenerator {
  getRectangle(): RectangleClient {
    return fitText(this.board, this.element as StickyNote).rectangle;
  }
}

export class StickyNoteComponent extends GeometryComponent {
  initializeGenerator(): void {
    super.initializeGenerator();
    this.shapeGenerator = new StickyShapeGenerator(this.board);
  }

  initializeTextManage(): void {
    const element = this.element as StickyNote;
    this.textGenerator = new StickyTextGenerator(this.board, element, element.text, {
      onChange: (current, { newText, width, height }) => {
        if (newText) DrawTransforms.setText(this.board, current, newText, width, height);
      },
      getRenderRectangle: (current) => {
        const { rectangle, scale } = fitText(this.board, current as StickyNote);
        const [centerX, centerY] = RectangleClient.getCenterPoint(rectangle);
        return RectangleClient.getRectangleByCenterPoint([centerX, centerY], rectangle.width * scale, rectangle.height * scale);
      },
    });
    this.textGenerator.initialize();
  }

  initialize(): void {
    super.initialize();
    this.styleText();
  }

  onContextChanged(...[value, previous]: Parameters<GeometryComponent['onContextChanged']>): void {
    super.onContextChanged(value, previous);
    this.styleText();
  }

  private styleText(): void {
    const element = this.element as StickyNote;
    const { rectangle, scale } = fitText(this.board, element);
    const [centerX, centerY] = RectangleClient.getCenterPoint(rectangle);
    const { foreignObject } = this.textGenerator.textManages[0];
    foreignObject.setAttribute(
      'transform',
      `translate(${centerX} ${centerY}) scale(${scale}) translate(${-centerX} ${-centerY})`,
    );

    const group = this.getElementG();
    group.classList.add('sticky-note');
    group.style.color = resolveTextInkForFill(getPaperFill(element), getBoardThemeMode(this.board.theme));
  }
}
