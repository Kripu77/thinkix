import type { PlaitBoard } from '@plait/core';
import { withFrameClipboard } from './with-frame-clipboard';
import { withFrameDraw, withFrameResize } from './with-frame-draw';
import { withFrameElement } from './with-frame-element';
import { withFrameMembers } from './with-frame-members';

export const withFrames = (board: PlaitBoard): PlaitBoard =>
  withFrameResize(withFrameDraw(withFrameMembers(withFrameClipboard(withFrameElement(board)))));
