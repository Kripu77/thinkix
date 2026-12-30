import type { ReactNode } from 'react';
import { CaretDownIcon, CornersOutIcon, GridNineIcon, ScribbleIcon, SlideshowIcon } from '@phosphor-icons/react';
import { useBoard } from '@plait-board/react-board';
import type { DrawingTool, ToolConfig } from '@thinkix/shared';
import { Button, Collapsible, CollapsibleContent, CollapsibleTrigger, Switch, cn } from '@thinkix/ui';
import { Drawer, DrawerContent, DrawerTitle } from '@thinkix/ui/components/ui/drawer';
import { CanvasModePanel } from '@/features/board/grid/components';
import { useGridConfig } from '@/features/board/grid/hooks/use-grid-config';
import { useBoardState } from '@/features/board/hooks/use-board-state';
import { setFrameListOpen } from '@/features/frames/list/frame-list-store';
import { SHAPE_TOOL_CONFIGS, THEME } from '@/shared/constants';
import { fitToScreen } from './ZoomToolbar';

const ROW = "flex h-11 w-full items-center justify-start gap-3 px-3 text-sm font-medium [&_svg:not([class*='size-'])]:size-5";

interface MoreToolsProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  tools: ToolConfig[];
}

export function MoreTools({ isOpen, onOpenChange, tools }: MoreToolsProps) {
  const board = useBoard();
  const { state, setActiveTool, toggleHanddrawn } = useBoardState();
  const gridConfig = useGridConfig();

  const closeAfter = (action: () => void) => () => {
    action();
    onOpenChange(false);
  };

  const renderTool = ({ id, label, icon }: ToolConfig, className: string, name?: ReactNode) => (
    <Button
      aria-label={label}
      aria-pressed={state.activeTool === id}
      className={cn("[&_svg:not([class*='size-'])]:size-6", className, state.activeTool === id && THEME.toolbar.buttonSelected)}
      key={id}
      onClick={closeAfter(() => setActiveTool(id as DrawingTool))}
      variant="ghost"
    >
      {icon}
      {name}
    </Button>
  );

  return (
    <Drawer onOpenChange={onOpenChange} open={isOpen}>
      <DrawerContent className="mx-auto max-w-lg">
        <DrawerTitle className="sr-only">More tools</DrawerTitle>
        <div className="overflow-y-auto overscroll-contain px-3 pb-3">
          <div className="grid grid-cols-4 gap-1">
            {tools.map((tool) => renderTool(tool, 'h-16 flex-col gap-1 px-1 text-xs', tool.label))}
          </div>
          <h2 className="mt-2 px-3 py-1 text-xs text-muted-foreground">Shapes</h2>
          <div className="grid grid-cols-6 gap-1">{SHAPE_TOOL_CONFIGS.map((tool) => renderTool(tool, 'h-11 px-0'))}</div>
          <div className="my-2 h-px bg-border" />
          <Button className={ROW} onClick={closeAfter(() => fitToScreen(board))} variant="ghost">
            <CornersOutIcon />
            Zoom to fit
          </Button>
          <Button className={ROW} onClick={closeAfter(() => setFrameListOpen(true))} variant="ghost">
            <SlideshowIcon />
            Frames
          </Button>
          <label className={ROW}>
            <ScribbleIcon />
            Hand-drawn style
            <Switch checked={state.handdrawn} className="ml-auto" onCheckedChange={toggleHanddrawn} />
          </label>
          <Collapsible>
            <CollapsibleTrigger asChild>
              <Button className={cn(ROW, 'group')} variant="ghost">
                <GridNineIcon />
                Canvas mode
                <CaretDownIcon className="ml-auto size-4 transition-transform duration-150 group-data-[state=open]:rotate-180" />
              </Button>
            </CollapsibleTrigger>
            <CollapsibleContent>
              <CanvasModePanel {...gridConfig} />
            </CollapsibleContent>
          </Collapsible>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
