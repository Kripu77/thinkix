import { STICKY_COLORS, type StickyColorName } from '@/shared/constants';

export const NODE_SHAPES = ['box', 'pill', 'oval', 'diamond', 'database', 'document', 'cloud', 'hexagon'] as const;
export type NodeShape = (typeof NODE_SHAPES)[number];

export interface FlowNode {
  id: string;
  label: string;
  shape: NodeShape;
  color?: StickyColorName;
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
  parent: number | null;
}

export interface GraphBlock {
  kind: 'flow' | 'sequence';
  direction: 'down' | 'right';
  nodes: Map<string, FlowNode>;
  edges: FlowEdge[];
}

export type Block =
  | GraphBlock
  | { kind: 'title'; text: string }
  | { kind: 'mind'; topics: Topic[] }
  | { kind: 'notes'; notes: { text: string; color?: StickyColorName }[] };

export const MAX_LINES = 400;

const GRAPH_HEADER = /^(flow|sequence)(?:\s+(down|right))?$/;
const MIND_HEADER = /^mind(?:\s+(.+))?$/;
const TITLE = /^#+\s+(.+)$/;
const ARROW = /\s+(<-->|<->|-->|->|--)\s+/;
const LABEL_START = /:(?=\s|$)/;
const ATTRIBUTES = /^(.*?)\s*\{([a-z ,]+)\}$/;
const BULLET = /^[-*]\s+/;

const isShape = (word: string): word is NodeShape => (NODE_SHAPES as readonly string[]).includes(word);
const isColor = (word: string): word is StickyColorName => Object.hasOwn(STICKY_COLORS, word);

function readText(raw: string): string {
  return raw.trim().replace(/^"(.*)"$/, '$1').replaceAll('\\n', '\n');
}

function readLabel(raw: string): { text: string; shape?: NodeShape; color?: StickyColorName } {
  const [, body, list] = ATTRIBUTES.exec(raw.trim()) ?? [];
  const words = list?.split(/[\s,]+/).filter(Boolean) ?? [];
  const isAttributeList = words.length > 0 && words.every((word) => isShape(word) || isColor(word));
  if (!isAttributeList) return { text: readText(raw) };
  return { text: readText(body), shape: words.find(isShape), color: words.find(isColor) };
}

/** Reads a drawing while it is still being written: every finished line adds one thing to `blocks`. */
export class DrawingParser {
  readonly blocks: Block[] = [];
  private position = 0;
  private lineCount = 0;
  private lastNode?: FlowNode;
  private open: { indent: number; key: string | number }[] = [];

  get isTooLong(): boolean {
    return this.lineCount > MAX_LINES;
  }

  /** `text` is everything written so far, not only the newest chunk. */
  read(text: string, isFinished = false): boolean {
    const end = isFinished ? text.length : text.lastIndexOf('\n') + 1;
    if (end <= this.position) return false;

    const lines = text.slice(this.position, end).split('\n');
    this.position = end;
    for (const line of lines) this.readLine(line);
    return true;
  }

  private readLine(raw: string) {
    const line = raw.replaceAll('\t', '  ').trimEnd();
    const text = line.trimStart();
    if (!text || text.startsWith('```') || ++this.lineCount > MAX_LINES) return;

    const indent = line.length - text.length;
    if (indent === 0 && this.startBlock(text)) return;

    const block = this.blocks.at(-1);
    if (block?.kind === 'mind') this.addTopic(block.topics, indent, text);
    else if (block?.kind === 'notes') this.addNote(block.notes, text);
    else this.addToGraph(block && block.kind !== 'title' ? block : this.startGraph('flow'), indent, text);
  }

  private startBlock(text: string): boolean {
    const [, title] = TITLE.exec(text) ?? [];
    const [, graph, direction] = GRAPH_HEADER.exec(text) ?? [];
    const mind = MIND_HEADER.exec(text);

    if (title) this.blocks.push({ kind: 'title', text: readText(title) });
    else if (graph) this.startGraph(graph as GraphBlock['kind'], direction as GraphBlock['direction']);
    else if (mind) this.blocks.push({ kind: 'mind', topics: mind[1] ? [{ text: readText(mind[1]), parent: null }] : [] });
    else if (text === 'notes') this.blocks.push({ kind: 'notes', notes: [] });
    else return false;

    this.open = [];
    return true;
  }

  private startGraph(kind: GraphBlock['kind'], direction: GraphBlock['direction'] = 'down'): GraphBlock {
    const block: GraphBlock = { kind, direction, nodes: new Map(), edges: [] };
    this.blocks.push(block);
    this.lastNode = undefined;
    return block;
  }

  private findParent(indent: number): string | number | undefined {
    while (this.open.length > 0 && this.open[this.open.length - 1].indent >= indent) this.open.pop();
    return this.open.at(-1)?.key;
  }

  private addTopic(topics: Topic[], indent: number, text: string) {
    const parent = this.findParent(indent) as number | undefined;
    const isRoot = topics.length === 0;
    topics.push({ text: readLabel(text.replace(BULLET, '')).text, parent: isRoot ? null : (parent ?? 0) });
    this.open.push({ indent, key: topics.length - 1 });
  }

  private addNote(notes: { text: string; color?: StickyColorName }[], raw: string) {
    const { text, color } = readLabel(raw.replace(BULLET, ''));
    notes.push({ text, color });
  }

  private addToGraph(block: GraphBlock, indent: number, text: string) {
    if (BULLET.test(text) && this.lastNode) {
      this.lastNode.fields.push(readText(text.replace(BULLET, '')));
      return;
    }

    const labelStart = text.search(LABEL_START);
    const head = labelStart < 0 ? text : text.slice(0, labelStart);
    const rest = labelStart < 0 ? '' : text.slice(labelStart + 1);
    if (ARROW.test(head)) this.addEdges(block, head, rest);
    else this.addNode(block, indent, head, rest);
  }

  private addNode(block: GraphBlock, indent: number, head: string, rest: string) {
    const isGroup = block.kind === 'flow' && head.startsWith('group ');
    const name = isGroup ? head.slice('group '.length) : head;
    const bare = readLabel(name);
    const { text, shape, color } = rest.trim() ? readLabel(rest) : bare;
    const parentId = this.findParent(indent) as string | undefined;

    const node = this.findNode(block, rest.trim() ? name.trim() : bare.text);
    node.label = text;
    node.shape = shape ?? node.shape;
    node.color = color ?? node.color;
    // A node keeps its first home, so groups can never contain each other.
    if (!node.isDeclared) Object.assign(node, { parentId, isGroup, isDeclared: true });

    if (node.isGroup) this.open.push({ indent, key: node.id });
    this.lastNode = node;
  }

  private addEdges(block: GraphBlock, head: string, label: string) {
    const parts = head.trim().split(ARROW);
    for (let index = 0; index + 2 < parts.length; index += 2) {
      const arrow = parts[index + 1];
      block.edges.push({
        from: this.findNode(block, parts[index].trim()).id,
        to: this.findNode(block, parts[index + 2].trim()).id,
        label: readText(label),
        isDashed: arrow === '-->' || arrow === '<-->',
        hasStartArrow: arrow.startsWith('<'),
        hasEndArrow: arrow.endsWith('>'),
      });
    }
    this.lastNode = undefined;
  }

  private findNode(block: GraphBlock, id: string): FlowNode {
    const existing = block.nodes.get(id);
    if (existing) return existing;
    const node: FlowNode = { id, label: id, shape: 'box', fields: [], isGroup: false, isDeclared: false };
    block.nodes.set(id, node);
    return node;
  }
}
