import { PlaitPointerType } from '@plait/core';
import type { DrawingTool, ToolConfig } from '@thinkix/shared';
import {
  ArrowRightIcon,
  CircleIcon,
  CloudIcon,
  CursorIcon,
  DiamondIcon,
  EraserIcon,
  FrameCornersIcon,
  HandIcon,
  HexagonIcon,
  ImageIcon,
  NoteIcon,
  OctagonIcon,
  PencilSimpleIcon,
  ParallelogramIcon,
  PentagonIcon,
  ShapesIcon,
  SquareIcon,
  StarIcon,
  TextTIcon,
  TreeStructureIcon,
  TriangleIcon,
} from '@phosphor-icons/react';
import { LaserBeamIcon, RoundedRectangleIcon, TrapezoidIcon } from './icons';

export const ERASER_POINTER = 'eraser';
const LASER_POINTER = 'laser';
export const STICKY_NOTE_POINTER = 'sticky-note';
export const FRAME_POINTER = 'frame';

export const TOOL_TO_POINTER: Record<DrawingTool, string> = {
  hand: PlaitPointerType.hand,
  select: PlaitPointerType.selection,

  mind: 'mind',
  draw: 'ink',
  laser: LASER_POINTER,
  eraser: ERASER_POINTER,
  stickyNote: STICKY_NOTE_POINTER,
  frame: FRAME_POINTER,

  rectangle: 'rectangle',
  ellipse: 'ellipse',
  diamond: 'diamond',
  triangle: 'triangle',
  roundRectangle: 'roundRectangle',
  parallelogram: 'parallelogram',
  trapezoid: 'trapezoid',
  pentagon: 'pentagon',
  hexagon: 'hexagon',
  octagon: 'octagon',
  star: 'star',
  cloud: 'cloud',

  arrow: 'straight',
  text: 'text',
  image: 'image',
};

export const DRAWING_TOOLS: Set<DrawingTool> = new Set([
  'draw',
  'rectangle',
  'ellipse',
  'diamond',
  'triangle',
  'roundRectangle',
  'parallelogram',
  'trapezoid',
  'pentagon',
  'hexagon',
  'octagon',
  'star',
  'cloud',
  'arrow',
  'mind',
  'frame',
]);

export const putsThingsDown = (tool: DrawingTool) => DRAWING_TOOLS.has(tool) || tool === 'text' || tool === 'stickyNote';

export const DEFAULT_TOOL: DrawingTool = 'select';

export const BASIC_TOOLS: ToolConfig[] = [
  { id: 'select', icon: <CursorIcon />, label: 'Select', shortcut: 'V' },
  { id: 'hand', icon: <HandIcon />, label: 'Pan', shortcut: 'H' },
  { id: 'laser', icon: <LaserBeamIcon />, label: 'Laser', shortcut: 'K' },
  { id: 'eraser', icon: <EraserIcon />, label: 'Eraser', shortcut: 'E' },
];

export const DRAWING_SECTION_TOOLS: ToolConfig[] = [
  { id: 'draw', icon: <PencilSimpleIcon />, label: 'Freehand', shortcut: 'P' },
];

export const ARROW_TOOL: ToolConfig = { id: 'arrow', icon: <ArrowRightIcon />, label: 'Arrow', shortcut: 'A' };

export const SHAPE_DROPDOWN_ICON = <ShapesIcon />;

export const SHAPE_TOOL_CONFIGS: ToolConfig[] = [
  { id: 'rectangle', icon: <SquareIcon />, label: 'Rectangle', shortcut: 'R' },
  { id: 'ellipse', icon: <CircleIcon />, label: 'Ellipse', shortcut: 'O' },
  { id: 'diamond', icon: <DiamondIcon />, label: 'Diamond', shortcut: 'D' },
  { id: 'triangle', icon: <TriangleIcon />, label: 'Triangle', shortcut: 'shift+T' },
  { id: 'roundRectangle', icon: <RoundedRectangleIcon />, label: 'Rounded rectangle', shortcut: 'shift+R' },
  { id: 'parallelogram', icon: <ParallelogramIcon />, label: 'Parallelogram', shortcut: 'shift+P' },
  { id: 'trapezoid', icon: <TrapezoidIcon />, label: 'Trapezoid', shortcut: 'shift+Z' },
  { id: 'pentagon', icon: <PentagonIcon />, label: 'Pentagon', shortcut: 'shift+5' },
  { id: 'hexagon', icon: <HexagonIcon />, label: 'Hexagon', shortcut: 'shift+6' },
  { id: 'octagon', icon: <OctagonIcon />, label: 'Octagon', shortcut: 'shift+8' },
  { id: 'star', icon: <StarIcon />, label: 'Star', shortcut: 'shift+S' },
  { id: 'cloud', icon: <CloudIcon />, label: 'Cloud', shortcut: 'shift+O' },
];

export const OTHER_TOOL_CONFIGS: ToolConfig[] = [
  { id: 'frame', icon: <FrameCornersIcon />, label: 'Frame', shortcut: 'F' },
  { id: 'mind', icon: <TreeStructureIcon />, label: 'Mind map', shortcut: 'M' },
  { id: 'stickyNote', icon: <NoteIcon />, label: 'Sticky note', shortcut: 'N' },
  { id: 'text', icon: <TextTIcon />, label: 'Text', shortcut: 'T' },
  { id: 'image', icon: <ImageIcon />, label: 'Image', shortcut: 'I' },
];

export const ALL_TOOLS = [
  ...BASIC_TOOLS,
  ...DRAWING_SECTION_TOOLS,
  ARROW_TOOL,
  ...SHAPE_TOOL_CONFIGS,
  ...OTHER_TOOL_CONFIGS,
];
