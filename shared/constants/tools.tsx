import { PlaitPointerType } from '@plait/core';
import type { DrawingTool, ToolConfig } from '@thinkix/shared';
import {
  ArrowRightIcon,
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

export const BASIC_TOOLS: ToolConfig[] = [
  { id: 'select', icon: <CursorIcon />, label: 'Select' },
  { id: 'hand', icon: <HandIcon />, label: 'Pan' },
  { id: 'laser', icon: <LaserBeamIcon />, label: 'Laser' },
  { id: 'eraser', icon: <EraserIcon />, label: 'Eraser' },
];

export const DRAWING_SECTION_TOOLS: ToolConfig[] = [
  { id: 'draw', icon: <PencilSimpleIcon />, label: 'Freehand' },
];

export const ARROW_TOOL: ToolConfig = { id: 'arrow', icon: <ArrowRightIcon />, label: 'Arrow' };

export const SHAPE_DROPDOWN_ICON = <ShapesIcon />;

export const SHAPE_TOOL_CONFIGS: ToolConfig[] = [
  { id: 'rectangle', icon: <SquareIcon />, label: 'Rectangle' },
  { id: 'ellipse', icon: <CircleIcon />, label: 'Ellipse' },
  { id: 'diamond', icon: <DiamondIcon />, label: 'Diamond' },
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
  { id: 'mind', icon: <TreeStructureIcon />, label: 'Mind map' },
  { id: 'stickyNote', icon: <NoteIcon />, label: 'Sticky note' },
  { id: 'text', icon: <TextTIcon />, label: 'Text' },
  { id: 'image', icon: <ImageIcon />, label: 'Image' },
];
