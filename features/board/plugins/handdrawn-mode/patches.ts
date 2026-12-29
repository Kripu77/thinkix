import { PlaitBoard, type PlaitElement } from '@plait/core';
import { Generator } from '@plait/common';
import { PlaitDrawElement } from '@plait/draw';
import type { RoughSVG } from 'roughjs/bin/svg';
import { getStoredHanddrawn, isHanddrawn, markHanddrawn } from './state';
import {
  createRoughSVGProxy,
  refreshBoardElements,
  replaceCleanPathsWithRough,
  setCurrentDrawingElement,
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
    } finally {
      setCurrentDrawingElement(previousElement);
    }

    if (!isHanddrawn(this.board) || !this.g) return;
    if (!PlaitDrawElement.isArrowLine(element) && !PlaitDrawElement.isVectorLine(element)) return;
    replaceCleanPathsWithRough(this.g, PlaitBoard.getRoughSVG(this.board), element);
  };
}

export function setHanddrawn(board: PlaitBoard, enabled: boolean): void {
  markHanddrawn(board, enabled);
  refreshBoardElements(board);
}

export function withHanddrawn(board: PlaitBoard): PlaitBoard {
  patchPlaitDrawing();
  markHanddrawn(board, getStoredHanddrawn());
  return board;
}
