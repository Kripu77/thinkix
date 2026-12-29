import { PlaitPointerType } from '@plait/core';
import type { DrawingTool, ToolConfig } from '@thinkix/shared';
import {
  ArrowRightIcon,
  ChatCircleIcon,
  CircleIcon,
  CloudIcon,
  CursorIcon,
  DiamondIcon,
  EraserIcon,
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

export const TOOL_TO_POINTER: Record<DrawingTool, string> = {
  hand: PlaitPointerType.hand,
  select: PlaitPointerType.selection,

  mind: 'mind',
  draw: 'ink',
  laser: LASER_POINTER,
  eraser: ERASER_POINTER,
  stickyNote: STICKY_NOTE_POINTER,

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
  // Plait already has a speech bubble shape called "comment".
  comment: 'board-comment',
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
]);

export const DEFAULT_TOOL: DrawingTool = 'select';

/** Picking Comment again closes the comments. */
export function pickTool(picked: DrawingTool, active: DrawingTool): DrawingTool {
  return picked === 'comment' && active === 'comment' ? DEFAULT_TOOL : picked;
}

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
  { id: 'triangle', icon: <TriangleIcon />, label: 'Triangle' },
  { id: 'roundRectangle', icon: <RoundedRectangleIcon />, label: 'Rounded rectangle' },
  { id: 'parallelogram', icon: <ParallelogramIcon />, label: 'Parallelogram' },
  { id: 'trapezoid', icon: <TrapezoidIcon />, label: 'Trapezoid' },
  { id: 'pentagon', icon: <PentagonIcon />, label: 'Pentagon' },
  { id: 'hexagon', icon: <HexagonIcon />, label: 'Hexagon' },
  { id: 'octagon', icon: <OctagonIcon />, label: 'Octagon' },
  { id: 'star', icon: <StarIcon />, label: 'Star' },
  { id: 'cloud', icon: <CloudIcon />, label: 'Cloud' },
];

export const OTHER_TOOL_CONFIGS: ToolConfig[] = [
  { id: 'mind', icon: <TreeStructureIcon />, label: 'Mind map', shortcut: 'M' },
  { id: 'stickyNote', icon: <NoteIcon />, label: 'Sticky note', shortcut: 'N' },
  { id: 'text', icon: <TextTIcon />, label: 'Text', shortcut: 'T' },
  { id: 'image', icon: <ImageIcon />, label: 'Image', shortcut: 'I' },
  { id: 'comment', icon: <ChatCircleIcon />, label: 'Comment', shortcut: 'C' },
];

export const ALL_TOOLS = [
  ...BASIC_TOOLS,
  ...DRAWING_SECTION_TOOLS,
  ARROW_TOOL,
  ...SHAPE_TOOL_CONFIGS,
  ...OTHER_TOOL_CONFIGS,
];

export const TOOL_SHORTCUTS = new Map(
  ALL_TOOLS.flatMap(({ id, shortcut }) => (shortcut ? [[shortcut.toLowerCase(), id] as const] : [])),
);
