'use client';

import { ArrowUUpLeftIcon, ArrowUUpRightIcon } from '@phosphor-icons/react';
import { useBoard } from '@plait-board/react-board';
import { HintButton } from '@thinkix/ui';
import { useUndoRedo } from '@thinkix/collaboration';
import { useWindowKeys } from '@/features/board/hooks/use-window-keys';
import { isField, isShortcut } from '@/features/board/utils/keyboard';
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

  useWindowKeys(
    (event) => {
      if (event.defaultPrevented || isField(event.target)) return;
      if (isShortcut('mod+z', event) && canUndo) {
        event.preventDefault();
        undo();
      } else if ((isShortcut('mod+y', event) || isShortcut('mod+shift+z', event)) && canRedo) {
        event.preventDefault();
        redo();
      }
    },
    { isOff: isInTalk },
  );

  const buttons = [
    { action: 'undo', label: 'Undo', shortcut: 'mod+z', Icon: ArrowUUpLeftIcon, disabled: !canUndo },
    { action: 'redo', label: 'Redo', shortcut: 'mod+shift+z', Icon: ArrowUUpRightIcon, disabled: !canRedo },
  ] as const;

  return (
    <div className={THEME.control.container}>
        {buttons.map(({ action, label, shortcut, Icon, disabled }) => (
          <HintButton
            key={action}
            className={THEME.control.button}
            data-testid={`${action}-button`}
            disabled={disabled}
            label={label}
            onClick={() => handleClick(action)}
            onPointerDown={keepBoardFocus}
            shortcut={shortcut}
            side="top"
            size="icon"
          >
            <Icon className={THEME.control.icon} />
          </HintButton>
        ))}
    </div>
  );
}
