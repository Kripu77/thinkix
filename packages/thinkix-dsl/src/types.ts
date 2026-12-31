export const NODE_SHAPES = ['box', 'pill', 'oval', 'diamond', 'database', 'document', 'cloud', 'hexagon'] as const;
export type NodeShape = (typeof NODE_SHAPES)[number];

export const COLORS = ['yellow', 'blue', 'green', 'pink', 'purple', 'orange'] as const;
export type Color = (typeof COLORS)[number];

export const ICONS = [
  'user', 'users', 'desktop', 'phone', 'globe', 'lock', 'key', 'shield', 'server', 'storage',
  'chip', 'bolt', 'queue', 'layers', 'gear', 'bell', 'mail', 'chat', 'card', 'cart', 'chart',
  'file', 'folder', 'search', 'brain', 'robot', 'code', 'branch', 'rocket', 'calendar', 'clock',
  'check', 'warning', 'truck', 'pin', 'package', 'store', 'bank', 'camera',
] as const;
export type Icon = (typeof ICONS)[number];

export interface FlowNode {
  id: string;
  label: string;
  detail?: string;
  icon?: Icon;
  shape: NodeShape;
  color?: Color;
  source?: string;
  fields: string[];
  isGroup: boolean;
  isDeclared: boolean;
  parentId?: string;
}

export interface FlowEdge {
  from: string;
  to: string;
  label: string;
  isDashed: boolean;
  hasStartArrow: boolean;
  hasEndArrow: boolean;
}

export interface Topic {
  text: string;
  source?: string;
  parent: number | null;
}

export interface Note {
  text: string;
  source?: string;
  color?: Color;
}

export interface GraphBlock {
  kind: 'flow' | 'sequence';
  direction: 'down' | 'right';
  nodes: Map<string, FlowNode>;
  edges: FlowEdge[];
}

export type Block =
  | GraphBlock
  | { kind: 'title'; text: string; source?: string }
  | { kind: 'frame'; name: string; text: string; source?: string }
  | { kind: 'mind'; topics: Topic[] }
  | { kind: 'notes'; notes: Note[] };
