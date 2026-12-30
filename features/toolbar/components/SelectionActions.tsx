import { CopyIcon, TrashIcon } from '@phosphor-icons/react';
import { useBoard } from '@plait-board/react-board';
import { deleteFragment, duplicateElements } from '@plait/core';
import { useBoardState } from '@/features/board/hooks/use-board-state';
import { THEME } from '@/shared/constants';
import { keepBoardFocus } from './keep-board-focus';
import { ToolbarButton } from './ToolbarButton';

export function SelectionActions() {
  const board = useBoard();
  const { isMobile } = useBoardState().state;
  const buttonProps = { isHintOff: isMobile, onPointerDown: keepBoardFocus };

  return (
    <>
      <ToolbarButton
        label="Duplicate"
        shortcut="mod+D"
        {...buttonProps}
        className="compact:[&_svg]:stroke-0"
        onClick={() => duplicateElements(board)}
      >
        <CopyIcon className={THEME.toolbar.icon} />
      </ToolbarButton>
      <ToolbarButton
        label="Delete"
        shortcut="backspace"
        {...buttonProps}
        className="compact:[&_svg]:stroke-0 hover:bg-destructive/10 hover:text-destructive"
        onClick={() => deleteFragment(board)}
      >
        <TrashIcon className={THEME.toolbar.icon} />
      </ToolbarButton>
    </>
  );
}
