import type { PlaitElement } from '@plait/core';
import { image } from '@thinkix/board-tools/elements/builders';
import { convertGraph } from './graph';
import { NODE_GAP, withRenderedDiagram, type RenderedDiagram } from './render';
import { convertSequence } from './sequence';

export interface MermaidToBoardResult {
  elements: PlaitElement[];
  warnings: string[];
}

const SMALLEST_GAP = 10;
const GRAPH_TYPES = /^(flowchart|state|class|er$|requirement)/;

function convertToImage(svg: SVGSVGElement): MermaidToBoardResult {
  const { width, height } = svg.viewBox.baseVal;
  svg.style.backgroundColor = '#ffffff';
  const markup = new XMLSerializer().serializeToString(svg);
  return {
    elements: [image(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`, width, height)],
    warnings: ['This diagram type is inserted as an image, so its parts are not editable.'],
  };
}

function convert(diagram: RenderedDiagram): MermaidToBoardResult & { growth?: number } {
  if (diagram.type === 'sequence') return convertSequence(diagram);
  if (diagram.graph && GRAPH_TYPES.test(diagram.type)) return convertGraph(diagram, diagram.graph);
  return convertToImage(diagram.svg);
}

export async function parseMermaidToBoard(definition: string): Promise<MermaidToBoardResult> {
  const { growth = 0, ...result } = await withRenderedDiagram(definition, convert);
  if (NODE_GAP - growth >= SMALLEST_GAP) return result;
  const { elements, warnings } = await withRenderedDiagram(definition, convert, NODE_GAP + growth);
  return { elements, warnings };
}
