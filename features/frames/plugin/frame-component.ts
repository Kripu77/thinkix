import {
  ACTIVE_STROKE_WIDTH,
  PlaitBoard,
  PlaitElement,
  RectangleClient,
  createRect,
  type OnContextChanged,
  type PlaitPluginElementContext,
  type Point,
} from '@plait/core';
import {
  CommonElementFlavour,
  PlaitCommonElementRef,
  createActiveGenerator,
  hasResizeHandle,
  type ActiveGenerator,
} from '@plait/common';
import { isFrame, type Frame } from '@thinkix/frames';
import { getBoardFillColors, getBoardThemeMode, getGridColors } from '@thinkix/shared';
import { FrameName } from './frame-name';

const CORNER_RADIUS = 6;

class FrameRef extends PlaitCommonElementRef {
  name: FrameName | null = null;
}

export const isOnFrameName = (frame: Frame, point: Point): boolean =>
  PlaitElement.getElementRef<FrameRef>(frame).name?.isHit(point) ?? false;

export const editFrameName = (frame: Frame): void => PlaitElement.getElementRef<FrameRef>(frame).name?.edit();

export class FrameComponent
  extends CommonElementFlavour<PlaitElement, PlaitBoard, FrameRef>
  implements OnContextChanged<PlaitElement, PlaitBoard>
{
  // Plain SVG, so it stays crisp in hand-drawn mode and looks the same in an exported image.
  private readonly slide = createRect({ x: 0, y: 0, width: 0, height: 0 });
  private activeGenerator!: ActiveGenerator;

  constructor() {
    super(new FrameRef());
  }

  initialize(): void {
    super.initialize();
    this.getElementG().classList.add('group');
    this.slide.setAttribute('rx', `${CORNER_RADIUS}`);
    this.slide.setAttribute('vector-effect', 'non-scaling-stroke');
    this.slide.classList.add('transition-[stroke]', 'duration-150', 'group-data-lit:stroke-ring', 'group-data-lit:stroke-2');
    this.getElementG().append(this.slide);
    this.activeGenerator = createActiveGenerator(this.board, {
      getRectangle: ({ points = [] }: PlaitElement) => RectangleClient.getRectangleByPoints(points),
      getStrokeWidth: () => ACTIVE_STROKE_WIDTH,
      getStrokeOpacity: () => 1,
      hasResizeHandle: () => hasResizeHandle(this.board, this.element),
    });
    this.getRef().updateActiveSection = () => this.drawSelection();
    this.drawSlide();
    this.drawName();
  }

  onContextChanged(
    current: PlaitPluginElementContext<PlaitElement, PlaitBoard>,
    previous: PlaitPluginElementContext<PlaitElement, PlaitBoard>,
  ): void {
    if (current.selected || previous.selected) this.drawSelection();
    // The board's theme and zoom, and the number of a frame, change without the frame itself.
    this.drawSlide();
    this.drawName();
  }

  destroy(): void {
    super.destroy();
    this.activeGenerator.destroy();
    this.getRef().name?.destroy();
  }

  private drawSelection(): void {
    this.activeGenerator.processDrawing(this.element, PlaitBoard.getActiveHost(this.board), { selected: this.selected });
  }

  private drawSlide(): void {
    const theme = getBoardThemeMode(this.board.theme);
    const { x, y, width, height } = RectangleClient.getRectangleByPoints(this.element.points ?? []);
    const attributes = {
      x,
      y,
      width,
      height,
      fill: getBoardFillColors(theme).surface,
      stroke: getGridColors('blank', theme).primary,
      // One that came in broken cannot be held, so it should not show either.
      visibility: isFrame(this.element) ? 'visible' : 'hidden',
    };
    Object.entries(attributes).forEach(([name, value]) => this.slide.setAttribute(name, `${value}`));
  }

  private drawName(): void {
    const ref = this.getRef();
    if (!isFrame(this.element)) {
      ref.name?.destroy();
      ref.name = null;
      return;
    }
    ref.name ??= new FrameName(this.board, this.element);
    ref.name.update(this.element, this.selected);
  }
}
