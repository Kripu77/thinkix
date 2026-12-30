'use client';

import { CopyIcon, ScribbleIcon, TrashIcon } from '@phosphor-icons/react';

import { useBoard } from '@plait-board/react-board';
import {
  getSelectedElements,
  deleteFragment,
  duplicateElements,
} from '@plait/core';
import { Button, cn, Hint } from '@thinkix/ui';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@thinkix/ui';
import { useBoardState } from '@/features/board/hooks/use-board-state';
import { MobileGridMenu } from '@/features/board/grid/components';
import { useCommentMode } from '@/features/comments';
import type { ToolConfig } from '@thinkix/shared';
import {
  BASIC_TOOLS,
  SHAPE_TOOL_CONFIGS,
  OTHER_TOOL_CONFIGS,
  SHAPE_DROPDOWN_ICON,
  ARROW_TOOL,
  DRAWING_SECTION_TOOLS,
  COMMAND_KEYS,
  THEME,
} from '@/shared/constants';
import { keepBoardFocus } from './keep-board-focus';
import { ToolbarButton } from './ToolbarButton';

export function BoardToolbar() {
  const board = useBoard();
  const { state, setActiveTool, toggleHanddrawn } = useBoardState();
  const { activeTool, handdrawn, isMobile } = state;
  const { isPlacing } = useCommentMode();
  const buttonProps = { isHintOff: isMobile, onPointerDown: keepBoardFocus };

  const selectedElements = getSelectedElements(board);
  const activeShapeTool = SHAPE_TOOL_CONFIGS.find((tool) => tool.id === activeTool);
  const isShapeActive = Boolean(activeShapeTool);

  const renderTool = (tool: ToolConfig) => (
    <ToolbarButton
      key={tool.id}
      label={tool.label}
      shortcut={tool.shortcut}
      {...buttonProps}
      isActive={activeTool === tool.id && !isPlacing}
      onClick={() => setActiveTool(tool.id)}
    >
      {tool.icon}
    </ToolbarButton>
  );

  return (
      <div className="pointer-events-auto min-w-0" data-moves-with-pane>
        <div className={cn(THEME.toolbar.container, 'no-scrollbar max-w-full overflow-x-auto')} data-testid="board-toolbar">
          {BASIC_TOOLS.map(renderTool)}

          <div className={THEME.toolbar.separator} />

          {DRAWING_SECTION_TOOLS.map(renderTool)}

          <DropdownMenu>
            <Hint isHintOff={isMobile} label="Shapes" shortcut={COMMAND_KEYS.shapes}>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className={cn(THEME.toolbar.button, isShapeActive && THEME.toolbar.buttonSelected)}
                  aria-label="Shapes"
                  data-testid="shapes-dropdown-trigger"
                >
                  {activeShapeTool ? activeShapeTool.icon : SHAPE_DROPDOWN_ICON}
                </Button>
              </DropdownMenuTrigger>
            </Hint>
            <DropdownMenuContent
              align="center"
              side="bottom"
              sideOffset={12}
            >
              {SHAPE_TOOL_CONFIGS.map((tool) => (
                <DropdownMenuItem
                  key={tool.id}
                  data-testid={`shape-tool-${tool.id}`}
                  onClick={() => setActiveTool(tool.id)}
                  className={activeTool === tool.id ? 'bg-accent' : undefined}
                  shortcut={tool.shortcut}
                >
                  {tool.icon}
                  <span>{tool.label}</span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          {renderTool(ARROW_TOOL)}

          <div className={THEME.toolbar.separator} />

          {OTHER_TOOL_CONFIGS.map(renderTool)}

          <div className={THEME.toolbar.separator} />

          <ToolbarButton
            label="Hand-drawn style"
            shortcut={COMMAND_KEYS.handdrawn}
            {...buttonProps}
            isActive={handdrawn}
            onClick={toggleHanddrawn}
          >
            <ScribbleIcon className={THEME.toolbar.icon} />
          </ToolbarButton>

          {isMobile && (
            <>
              <div className={THEME.toolbar.separator} />
              <MobileGridMenu />
            </>
          )}

          {selectedElements.length > 0 && (
            <>
              <div className={THEME.toolbar.separator} />
              <ToolbarButton
                label="Duplicate"
                shortcut="mod+D"
                {...buttonProps}
                onClick={() => duplicateElements(board)}
              >
                <CopyIcon className={THEME.toolbar.icon} />
              </ToolbarButton>
              <ToolbarButton
                label="Delete"
                shortcut="backspace"
                {...buttonProps}
                className="hover:bg-destructive/10 hover:text-destructive"
                onClick={() => deleteFragment(board)}
              >
                <TrashIcon className={THEME.toolbar.icon} />
              </ToolbarButton>
            </>
          )}
        </div>
      </div>
  );
}
