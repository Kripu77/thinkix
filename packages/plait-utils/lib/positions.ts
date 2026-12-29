import {
  toHostPoint,
  toHostPointFromViewBoxPoint,
  toScreenPointFromHostPoint,
  toViewBoxPoint,
  type PlaitBoard,
  type Point,
} from '@plait/core';

export const toBoardPoint = (board: PlaitBoard, clientX: number, clientY: number): Point =>
  toViewBoxPoint(board, toHostPoint(board, clientX, clientY));

export const toClientPoint = (board: PlaitBoard, x: number, y: number): Point =>
  toScreenPointFromHostPoint(board, toHostPointFromViewBoxPoint(board, [x, y]));
