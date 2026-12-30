import { Generator } from '@plait/common';
import { PlaitBoard, setStrokeLinecap } from '@plait/core';
import { getFillByElement, getStrokeColorByElement, getStrokeWidthByElement } from '@plait/draw';
import type { ScribbleElement } from '@thinkix/board-tools/elements/scribble';
import { applyGaussianSmoothing } from './helpers';

export class ScribbleRenderer extends Generator<ScribbleElement> {
  protected draw(element: ScribbleElement): SVGGElement {
    const g = PlaitBoard.getRoughSVG(this.board).curve(applyGaussianSmoothing(element.points), {
      strokeWidth: getStrokeWidthByElement(element),
      stroke: getStrokeColorByElement(this.board, element),
      fill: getFillByElement(this.board, element),
      fillStyle: 'solid',
    });
    setStrokeLinecap(g, 'round');
    return g;
  }

  canDraw(): boolean {
    return true;
  }
}
