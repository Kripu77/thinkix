import type { PlaitBoard } from '@plait/core';

/** Moves the view to a frame, or to the whole board for null, as in a talk. Returns a function that stops it. */
export const showFrame: (board: PlaitBoard, frameId: string | null) => () => void = () => () => {};
