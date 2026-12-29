'use client';

import { useEffect } from 'react';
import { ArrowUUpLeftIcon, ArrowUUpRightIcon } from '@phosphor-icons/react';
import { useBoard } from '@plait-board/react-board';
import { HintButton } from '@thinkix/ui';
import { useUndoRedo } from '@thinkix/collaboration';
import { useIsInTalk } from '@/features/present';
import { THEME } from '@/shared/constants';
import posthog from 'posthog-js';
import { keepBoardFocus } from './keep-board-focus';

export function UndoRedoButtons() {
  const isInTalk = useIsInTalk();
  const board = useBoard();
  const { canUndo, canRedo, undoStackSize, redoStackSize, isCollaborationMode, undo, redo } = useUndoRedo(board);

  const handleClick = (action: 'undo' | 'redo') => {
    posthog.capture(`${action}_triggered`, {
      undo_stack_size: undoStackSize,
      redo_stack_size: redoStackSize,
      collaboration_mode: isCollaborationMode,
    });
    if (action === 'undo') undo();
    else redo();
  };

  useEffect(() => {
    if (isInTalk) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || !(event.metaKey || event.ctrlKey) || event.altKey) {
        return;
      }

      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          !!target.closest(
            'input, textarea, select, [contenteditable="true"], [data-slate-editor="true"]',
          ))
      ) {
        return;
      }

      const key = event.key.toLowerCase();

      if (key === 'z' && !event.shiftKey && canUndo) {
        event.preventDefault();
        undo();
        return;
      }

      if ((key === 'y' || (key === 'z' && event.shiftKey)) && canRedo) {
        event.preventDefault();
        redo();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [canRedo, canUndo, isInTalk, redo, undo]);

  const buttons = [
    { action: 'undo', label: 'Undo', Icon: ArrowUUpLeftIcon, disabled: !canUndo },
    { action: 'redo', label: 'Redo', Icon: ArrowUUpRightIcon, disabled: !canRedo },
  ] as const;

  return (
    <div className={THEME.control.container}>
        {buttons.map(({ action, label, Icon, disabled }) => (
          <HintButton
            key={action}
            className={THEME.control.button}
            data-testid={`${action}-button`}
            disabled={disabled}
            label={label}
            onClick={() => handleClick(action)}
            onPointerDown={keepBoardFocus}
            side="top"
            size="icon"
          >
            <Icon className={THEME.control.icon} />
          </HintButton>
        ))}
    </div>
  );
}
