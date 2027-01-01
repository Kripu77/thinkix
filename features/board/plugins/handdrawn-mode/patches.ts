import { PlaitBoard, type PlaitElement } from '@plait/core';
import { Generator } from '@plait/common';
import { PlaitDrawElement, VectorLineShape, getArrowLinePoints } from '@plait/draw';
import type { RoughSVG } from 'roughjs/bin/svg';
import { stretchArrowheads } from './arrowheads';
import { getStoredHanddrawn, isHanddrawn, markHanddrawn } from './state';
import {
  createRoughSVGProxy,
  setCurrentDrawingElement,
  sketchPlainPaths,
} from './helpers';

const ROUGH_PROXIES = new WeakMap<RoughSVG, RoughSVG>();
let isPatched = false;

function patchPlaitDrawing(): void {
  if (isPatched) return;
  isPatched = true;

  const { getRoughSVG } = PlaitBoard;
  PlaitBoard.getRoughSVG = (board: PlaitBoard): RoughSVG => {
    const roughSVG = getRoughSVG(board);
    if (!isHanddrawn(board)) return roughSVG;
    const proxy = ROUGH_PROXIES.get(roughSVG) ?? createRoughSVGProxy(roughSVG);
    ROUGH_PROXIES.set(roughSVG, proxy);
    return proxy;
  };

  const { processDrawing } = Generator.prototype;
  Generator.prototype.processDrawing = function (
    this: Generator & { board: PlaitBoard; g?: SVGGElement },
    element: PlaitElement,
    parentG: SVGGElement,
    data?: unknown
  ): void {
    const previousElement = setCurrentDrawingElement(element);
    try {
      processDrawing.call(this, element, parentG, data);
      if (!this.g || !isHanddrawn(this.board)) return;
      const isArrow = PlaitDrawElement.isArrowLine(element);
      if (isArrow) stretchArrowheads(this.g, element, getArrowLinePoints(this.board, element));
      if (!isArrow && !PlaitDrawElement.isVectorLine(element)) return;
      sketchPlainPaths(this.g, PlaitBoard.getRoughSVG(this.board), element.shape === VectorLineShape.curve && !isArrow);
    } finally {
      setCurrentDrawingElement(previousElement);
    }
  };
}

export function withHanddrawn(board: PlaitBoard): PlaitBoard {
  patchPlaitDrawing();
  markHanddrawn(board, getStoredHanddrawn());
  return board;
}
