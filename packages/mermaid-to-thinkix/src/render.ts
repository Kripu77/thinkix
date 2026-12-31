import type { Mermaid } from 'mermaid';
import { DEFAULT_FONT_FAMILY } from '@plait/common';

const FONT_SIZE = 14;
export const NODE_GAP = 50;

const CONFIG: Parameters<Mermaid['initialize']>[0] = {
  startOnLoad: false,
  securityLevel: 'strict',
  suppressErrorRendering: true,
  theme: 'base',
  htmlLabels: true,
  fontFamily: DEFAULT_FONT_FAMILY,
  themeVariables: { fontFamily: DEFAULT_FONT_FAMILY, fontSize: `${FONT_SIZE}px` },
  flowchart: { htmlLabels: true },
  sequence: {
    actorFontFamily: DEFAULT_FONT_FAMILY,
    actorFontSize: FONT_SIZE,
    messageFontFamily: DEFAULT_FONT_FAMILY,
    messageFontSize: FONT_SIZE,
    noteFontFamily: DEFAULT_FONT_FAMILY,
    noteFontSize: FONT_SIZE,
  },
};

export interface GraphNode {
  id: string;
  domId?: string;
  parentId?: string;
  isGroup: boolean;
  shape?: string;
  cssStyles?: string[];
  cssCompiledStyles?: string[];
}

export interface GraphEdge {
  id: string;
  start?: string;
  end?: string;
  arrowTypeStart?: string;
  arrowTypeEnd?: string;
  thickness?: string;
  pattern?: string;
  classes?: string;
  style?: string[];
  cssCompiledStyles?: string[];
}

export interface GraphData {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface RenderedDiagram {
  type: string;
  svg: SVGSVGElement;
  graph?: GraphData;
}

let renderCount = 0;

export async function withRenderedDiagram<T>(
  definition: string,
  read: (diagram: RenderedDiagram) => T,
  nodeGap = NODE_GAP,
): Promise<T> {
  const { default: mermaid } = await import('mermaid');
  mermaid.initialize({ ...CONFIG, flowchart: { ...CONFIG.flowchart, nodeSpacing: nodeGap, rankSpacing: nodeGap } });

  const diagram = await mermaid.mermaidAPI.getDiagramFromText(definition);
  const { svg: markup } = await mermaid.render(`thinkix-mermaid-${++renderCount}`, definition);

  const stage = document.createElement('div');
  stage.setAttribute('aria-hidden', 'true');
  stage.style.cssText = 'position:fixed;left:0;top:0;visibility:hidden;pointer-events:none;z-index:-1';
  stage.innerHTML = markup;
  const svg = stage.querySelector('svg');
  if (!svg) throw new Error('Mermaid returned no drawing');

  const { width, height } = svg.viewBox.baseVal;
  svg.style.maxWidth = 'none';
  svg.setAttribute('width', String(width));
  svg.setAttribute('height', String(height));
  document.body.appendChild(stage);

  try {
    const db = diagram.db as { getData?: () => GraphData };
    return read({ type: diagram.type, svg, graph: db.getData?.() });
  } finally {
    stage.remove();
  }
}
