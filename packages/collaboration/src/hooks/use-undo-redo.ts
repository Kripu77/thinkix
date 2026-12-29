'use client';

import { useCallback } from 'react';
import type { PlaitBoard } from '@plait/core';
import { useOptionalYjsCollaboration } from '../collaboration-room';

export function useUndoRedo(board: PlaitBoard | null) {
  const collaboration = useOptionalYjsCollaboration();
  const undoStackSize = collaboration?.undoStackSize ?? board?.history.undos.length ?? 0;
  const redoStackSize = collaboration?.redoStackSize ?? board?.history.redos.length ?? 0;

  return {
    canUndo: undoStackSize > 0,
    canRedo: redoStackSize > 0,
    undoStackSize,
    redoStackSize,
    isCollaborationMode: collaboration !== null,
    undo: useCallback(() => board?.undo(), [board]),
    redo: useCallback(() => board?.redo(), [board]),
  };
}
