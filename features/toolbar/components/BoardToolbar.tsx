'use client';

import { useState } from 'react';
import dynamic from 'next/dynamic';
import { DotsThreeIcon, ScribbleIcon } from '@phosphor-icons/react';

import { useBoard } from '@plait-board/react-board';
import { getSelectedElements } from '@plait/core';
import { Button, cn, Hint, useIsCompact } from '@thinkix/ui';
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
  ALL_TOOLS,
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
import { StyleBar } from './inline/StyleBar';
import { SelectionActions } from './SelectionActions';
import { ToolbarButton } from './ToolbarButton';
import { UndoRedoButtons } from './UndoRedoButtons';

const MoreTools = dynamic(() => import('./MoreTools').then((mod) => mod.MoreTools), { ssr: false });

const MAIN_TOOL_IDS = ['select', 'draw', 'stickyNote', 'text'];
const MAIN_TOOLS = ALL_TOOLS.filter(({ id }) => MAIN_TOOL_IDS.includes(id));
const MORE_TOOLS = ALL_TOOLS.filter((tool) => !MAIN_TOOLS.includes(tool) && !SHAPE_TOOL_CONFIGS.includes(tool));

export function BoardToolbar() {
  const board = useBoard();
  const { state, setActiveTool, toggleHanddrawn } = useBoardState();
  const { activeTool, handdrawn, isMobile } = state;
  const { isPlacing } = useCommentMode();
  const isCompact = useIsCompact();
  const [isMoreOpen, setIsMoreOpen] = useState(false);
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

  if (isCompact) {
    const otherTool = isPlacing ? undefined : [...MORE_TOOLS, ...SHAPE_TOOL_CONFIGS].find(({ id }) => id === activeTool);

    return (
      <div className="pointer-events-auto absolute inset-x-0 bottom-0 mx-auto w-fit max-w-full" data-moves-with-pane>
        <div
          className={cn(THEME.toolbar.container, 'max-w-full max-[359px]:gap-0 max-[359px]:[&>button]:w-11 max-[359px]:[&>button]:min-w-0 max-[359px]:[&>button]:shrink')}
          data-testid="board-toolbar"
        >
          {MAIN_TOOLS.map(renderTool)}
          <ToolbarButton
            aria-expanded={isMoreOpen}
            aria-haspopup="dialog"
            aria-label={otherTool ? `More tools, ${otherTool.label} is on` : 'More tools'}
            isActive={Boolean(otherTool)}
            label="More tools"
            {...buttonProps}
            onClick={() => setIsMoreOpen(true)}
          >
            {otherTool?.icon ?? <DotsThreeIcon weight="bold" />}
          </ToolbarButton>
          <div className={THEME.toolbar.separator} />
          <UndoRedoButtons />
        </div>
        <StyleBar />
        <MoreTools isOpen={isMoreOpen} onOpenChange={setIsMoreOpen} tools={MORE_TOOLS} />
      </div>
    );
  }

  return (
      <div className="pointer-events-auto relative min-w-0" data-moves-with-pane>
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
              <SelectionActions />
            </>
          )}
        </div>
        <StyleBar />
      </div>
  );
}
