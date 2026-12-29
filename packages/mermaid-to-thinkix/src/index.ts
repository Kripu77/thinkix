import type { PlaitElement } from '@plait/core';
import { image } from './elements';
import { convertGraph } from './graph';
import { withRenderedDiagram } from './render';
import { convertSequence } from './sequence';

export interface MermaidToBoardResult {
  elements: PlaitElement[];
  warnings: string[];
}

const GRAPH_TYPES = /^(flowchart|state|class|er$|requirement)/;

/** Diagrams without a board equivalent (pie, gantt, …) come back as a single picture. */
function convertToImage(svg: SVGSVGElement): MermaidToBoardResult {
  const { width, height } = svg.viewBox.baseVal;
  svg.style.backgroundColor = '#ffffff';
  const markup = new XMLSerializer().serializeToString(svg);
  return {
    elements: [image(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`, width, height)],
    warnings: ['This diagram type is inserted as an image, so its parts are not editable.'],
  };
}

export function parseMermaidToBoard(definition: string): Promise<MermaidToBoardResult> {
  return withRenderedDiagram(definition, (diagram) => {
    if (diagram.type === 'sequence') return convertSequence(diagram);
    if (diagram.graph && GRAPH_TYPES.test(diagram.type)) return convertGraph(diagram, diagram.graph);
    return convertToImage(diagram.svg);
  });
}
