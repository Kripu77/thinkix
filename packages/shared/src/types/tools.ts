export type DrawingTool =
  | 'select'
  | 'hand'
  | 'mind'
  | 'draw'
  | 'laser'
  | 'eraser'
  | 'stickyNote'
  | 'frame'
  | 'rectangle'
  | 'ellipse'
  | 'diamond'
  | 'triangle'
  | 'roundRectangle'
  | 'parallelogram'
  | 'trapezoid'
  | 'pentagon'
  | 'hexagon'
  | 'octagon'
  | 'star'
  | 'cloud'
  | 'arrow'
  | 'text'
  | 'image';

export interface ToolConfig {
  id: DrawingTool;
  icon: React.ReactNode;
  label: string;
  shortcut?: string;
}
