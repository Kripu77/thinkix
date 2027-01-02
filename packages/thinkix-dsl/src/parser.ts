import {
  COLORS,
  ICONS,
  NODE_SHAPES,
  type Block,
  type Color,
  type FlowNode,
  type GraphBlock,
  type Icon,
  type NodeShape,
  type Note,
  type Topic,
} from './types';

export const MAX_LINES = 400;

const GRAPH_HEADER = /^(flow|sequence)(?:\s+(down|right))?$/;
const MIND_HEADER = /^mind(?:\s+(.+))?$/;
const FRAME_HEADER = /^frame\s+(?![\s<-])(.+)$/;
const TITLE = /^#+\s+(.+)$/;
const ARROW = /\s+(<-->|<->|-->|->|--)\s+/;
const LABEL_START = /:(?=\s|$)/;
const MARKS = /\s*(?<![/=])\{([a-z ,]+)\}(?!\/)/g;
const SOURCE = /\s*\{@([^{}]*)\}/;
const JOINED_SOURCE = /\{([a-z ,]+) @/;
const DETAIL = /\s+\|(?:\s+|$)/;
const BULLET = /^[-*]\s+/;

const isShape = (word: string): word is NodeShape => (NODE_SHAPES as readonly string[]).includes(word);
const isIcon = (word: string): word is Icon => (ICONS as readonly string[]).includes(word);
const isColor = (word: string): word is Color => (COLORS as readonly string[]).includes(word);
const isMark = (word: string) => isShape(word) || isIcon(word) || isColor(word);

function readText(raw: string): string {
  return raw.replace(SOURCE, '').trim().replace(/^"(.*)"$/, '$1').replaceAll('\\n', '\n');
}

interface Marks {
  shape?: NodeShape;
  color?: Color;
  icon?: Icon;
}

interface Label extends Marks {
  text: string;
  source?: string;
}

function readLabel(marked: string): Label {
  const source = SOURCE.exec(marked)?.[1] || undefined;
  const marks: string[] = [];
  const text = marked.replace(SOURCE, '').replace(MARKS, (braces, list: string) => {
    const words = list.split(/[\s,]+/);
    if (!words.some(isMark)) return braces;
    marks.push(...words);
    return '';
  });
  return { text: readText(text), shape: marks.find(isShape), color: marks.find(isColor), icon: marks.find(isIcon), source };
}

function addMarks(node: FlowNode, { shape, color, icon }: Marks) {
  node.shape = shape ?? node.shape;
  node.color = color ?? node.color;
  node.icon = icon ?? node.icon;
}

export class DrawingParser {
  readonly sources = new Set<string>();
  readonly blocks: Block[] = [];
  private position = 0;
  private lineCount = 0;
  private lastNode?: FlowNode;
  private margin?: number;
  private open: { indent: number; key: string | number }[] = [];

  get isTooLong(): boolean {
    return this.lineCount > MAX_LINES;
  }

  read(text: string, isFinished = false): boolean {
    const end = isFinished ? text.length : text.lastIndexOf('\n') + 1;
    if (end <= this.position) return false;

    const lines = text.slice(this.position, end).split('\n');
    this.position = end;
    for (const line of lines) this.readLine(line);
    return true;
  }

  private readLine(raw: string) {
    const line = raw.replaceAll('\t', '  ').replace(JOINED_SOURCE, '{$1} {@').trimEnd();
    const text = line.trimStart();
    if (!text || text.startsWith('```') || ++this.lineCount > MAX_LINES) return;

    const spaces = line.length - text.length;
    this.margin ??= spaces;
    const indent = Math.max(0, spaces - this.margin);
    if (spaces === 0 && this.startFrame(text)) return;
    if (indent === 0 && this.startBlock(text)) return;

    const block = this.blocks.at(-1);
    if (block?.kind === 'mind') this.addTopic(block.topics, indent, text);
    else if (block?.kind === 'notes') this.addNote(block.notes, text);
    else this.addToGraph(block?.kind === 'flow' || block?.kind === 'sequence' ? block : this.startGraph('flow'), indent, text);
  }

  private startFrame(text: string): boolean {
    const [, heading] = FRAME_HEADER.exec(text) ?? [];
    if (!heading) return false;
    const { text: name, source } = this.readMarked(heading);
    this.blocks.push({ kind: 'frame', name, text: name, source });
    this.margin = undefined;
    this.open = [];
    return true;
  }

  private startBlock(text: string): boolean {
    const [, title] = TITLE.exec(text) ?? [];
    const [, graph, direction] = GRAPH_HEADER.exec(text) ?? [];
    const mind = MIND_HEADER.exec(text);

    const last = this.blocks.at(-1);
    if (title && last?.kind === 'frame') this.renameFrame(last, this.readMarked(title));
    else if (title) this.blocks.push({ kind: 'title', ...this.readMarked(title) });
    else if (graph) this.startGraph(graph as GraphBlock['kind'], direction as GraphBlock['direction']);
    else if (mind) this.blocks.push({ kind: 'mind', topics: mind[1] ? [{ ...this.readMarked(mind[1]), parent: null }] : [] });
    else if (text === 'notes') this.blocks.push({ kind: 'notes', notes: [] });
    else return false;

    this.open = [];
    return true;
  }

  private renameFrame(frame: Extract<Block, { kind: 'frame' }>, { text, source = frame.source }: { text: string; source?: string }) {
    this.blocks[this.blocks.length - 1] = { ...frame, text, source };
  }

  private keepSource(source?: string): string | undefined {
    if (source) this.sources.add(source);
    return source;
  }

  private readMarked(raw: string): { text: string; source?: string } {
    const { text, source } = readLabel(raw);
    return { text, source: this.keepSource(source) };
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
    topics.push({ ...this.readMarked(text.replace(BULLET, '')), parent: isRoot ? null : (parent ?? 0) });
    this.open.push({ indent, key: topics.length - 1 });
  }

  private addNote(notes: Note[], raw: string) {
    notes.push({ ...this.readMarked(raw.replace(BULLET, '')), color: readLabel(raw).color });
  }

  private addToGraph(block: GraphBlock, indent: number, text: string) {
    if (BULLET.test(text) && this.lastNode) {
      this.lastNode.fields.push(readLabel(text.replace(BULLET, '')).text);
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
    const marked = readLabel(rest.trim() ? rest : name);
    const [label, ...detail] = marked.text.split(DETAIL);
    const parentId = this.findParent(indent) as string | undefined;

    const node = this.findNode(block, name);
    addMarks(node, marked);
    node.label = label;
    node.detail = detail.join(' ') || undefined;
    node.source = this.keepSource(marked.source) ?? node.source;
    if (!node.isDeclared) Object.assign(node, { parentId, isGroup, isDeclared: true });

    if (node.isGroup) this.open.push({ indent, key: node.id });
    this.lastNode = node;
  }

  private addEdges(block: GraphBlock, head: string, label: string) {
    const parts = head.replace(SOURCE, '').trim().split(ARROW);
    for (let index = 0; index + 2 < parts.length; index += 2) {
      const arrow = parts[index + 1];
      block.edges.push({
        from: this.findNode(block, parts[index]).id,
        to: this.findNode(block, parts[index + 2]).id,
        label: readLabel(label).text,
        isDashed: arrow === '-->' || arrow === '<-->',
        hasStartArrow: arrow.startsWith('<'),
        hasEndArrow: arrow.endsWith('>'),
      });
    }
    this.lastNode = undefined;
  }

  private findNode(block: GraphBlock, marked: string): FlowNode {
    const { text: id, ...marks } = readLabel(marked);
    const node: FlowNode = block.nodes.get(id)
      ?? { id, label: id, shape: 'box', fields: [], isGroup: false, isDeclared: false };
    addMarks(node, marks);
    block.nodes.set(id, node);
    return node;
  }
}
