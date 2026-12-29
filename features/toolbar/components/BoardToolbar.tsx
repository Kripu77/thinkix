'use client';

import { CopyIcon, ScribbleIcon, TrashIcon } from '@phosphor-icons/react';

import { useBoard } from '@plait-board/react-board';
import {
  getSelectedElements,
  deleteFragment,
  duplicateElements,
} from '@plait/core';
import {
  cn, Button } from '@thinkix/ui';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@thinkix/ui';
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
  THEME,
} from '@/shared/constants';
import { keepBoardFocus } from './keep-board-focus';
import { useToolShortcuts } from './use-tool-shortcuts';

interface ToolbarButtonProps {
  label: string;
  shortcut?: string;
  isMobile: boolean;
  isActive?: boolean;
  className?: string;
  onClick: () => void;
  children: React.ReactNode;
}

function ToolbarButton({
  label,
  shortcut,
  isMobile,
  isActive,
  className,
  onClick,
  children,
}: ToolbarButtonProps) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className={cn(THEME.toolbar.button, isActive && THEME.toolbar.buttonSelected, className)}
          aria-label={label}
          aria-pressed={isActive}
          onPointerDown={keepBoardFocus}
          onClick={onClick}
        >
          {children}
        </Button>
      </TooltipTrigger>
      {!isMobile && (
        <TooltipContent side="bottom">
          {label}
          {shortcut && <kbd className="ml-2 font-sans opacity-60">{shortcut}</kbd>}
        </TooltipContent>
      )}
    </Tooltip>
  );
}

export function BoardToolbar() {
  const board = useBoard();
  const { state, setActiveTool, toggleHanddrawn } = useBoardState();
  const { activeTool, handdrawn, isMobile } = state;
  const { isPlacing } = useCommentMode();
  useToolShortcuts();

  const selectedElements = getSelectedElements(board);
  const activeShapeTool = SHAPE_TOOL_CONFIGS.find((tool) => tool.id === activeTool);
  const isShapeActive = Boolean(activeShapeTool);

  const renderTool = (tool: ToolConfig) => (
    <ToolbarButton
      key={tool.id}
      label={tool.label}
      shortcut={tool.shortcut}
      isMobile={isMobile}
      isActive={activeTool === tool.id && !isPlacing}
      onClick={() => setActiveTool(tool.id)}
    >
      {tool.icon}
    </ToolbarButton>
  );

  return (
      <div className="absolute inset-x-0 top-4 z-50 mx-auto w-fit max-w-[calc(100cqw-1rem)]">
        <div className={cn(THEME.toolbar.container, 'no-scrollbar max-w-full overflow-x-auto')} data-testid="board-toolbar">
          {BASIC_TOOLS.map(renderTool)}

          <div className={THEME.toolbar.separator} />

          {DRAWING_SECTION_TOOLS.map(renderTool)}

          <DropdownMenu>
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
                >
                  {tool.icon}
                  <span>{tool.label}</span>
                  {tool.shortcut && (
                    <kbd className="ml-auto pl-4 font-sans text-xs text-muted-foreground">{tool.shortcut}</kbd>
                  )}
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
            isMobile={isMobile}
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
                isMobile={isMobile}
                onClick={() => duplicateElements(board)}
              >
                <CopyIcon className={THEME.toolbar.icon} />
              </ToolbarButton>
              <ToolbarButton
                label="Delete"
                isMobile={isMobile}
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
