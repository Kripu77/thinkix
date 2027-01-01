import type { PlaitElement, PlaitGroup, Point } from '@plait/core';
import { StrokeStyle } from '@plait/common';
import { BasicShapes, FlowchartSymbols } from '@plait/draw';
import { lineEnd } from './graph';
import { FILLS, HAIRLINE, group, line, shape, textBlock } from '@thinkix/board-tools/elements/builders';
import { centerOf, measureShape, readLabel, readPath, toHexColor } from './measure';
import type { RenderedDiagram } from './render';
import { TEXT_MARGIN } from './fit';
import type { MermaidToBoardResult } from './index';

const NUMBER_BADGE_SIZE = 22;

function endType(element: Element, attribute: string): string | undefined {
  const marker = element.getAttribute(attribute);
  if (!marker) return undefined;
  if (marker.includes('crosshead')) return 'arrow_cross';
  return marker.includes('filled-head') ? 'dependency' : 'arrow_point';
}

export function convertSequence({ svg }: RenderedDiagram): MermaidToBoardResult {
  const elements: PlaitElement[] = [];
  const badges: PlaitElement[] = [];
  const groups: PlaitGroup[] = [];
  const participants = new Map<string, PlaitElement[]>();
  let messageTexts: PlaitElement[] = [];

  const joinParticipant = (name: string | null | undefined, element: PlaitElement) => {
    if (name) participants.set(name, [...(participants.get(name) ?? []), element]);
  };

  const endpoints = (element: SVGLineElement): [Point, Point] => {
    const { x1, y1, x2, y2 } = element;
    return [
      [x1.baseVal.value, y1.baseVal.value],
      [x2.baseVal.value, y2.baseVal.value],
    ];
  };

  const boxed = (rect: SVGGraphicsElement, textClass: string, corners: BasicShapes, fill: string) => {
    const texts = [...(rect.parentElement?.querySelectorAll(`text.${textClass}`) ?? [])];
    const labels = texts.flatMap((text) => readLabel(svg, text) ?? []);
    const leaves = labels.flatMap((label, index) =>
      index === 0 ? label.leaves : [{ text: '\n' }, ...label.leaves],
    );
    return shape(corners, measureShape(svg, rect), { fill }, leaves.length > 0 ? { ...labels[0], leaves } : null);
  };

  const pushText = (element: Element) => {
    const label = readLabel(svg, element);
    const block = label && textBlock(label);
    if (block) elements.push(block);
    return block;
  };

  for (const element of svg.querySelectorAll<SVGGraphicsElement>('rect, line, path, polygon, circle, text')) {
    if (element.closest('defs, marker')) continue;
    const classes = element.classList;
    const figure = element.closest<SVGGElement>('g.actor-man');
    const isMessage = classes.contains('messageLine0') || classes.contains('messageLine1');

    if (figure) {
      const part = convertFigurePart(svg, element);
      if (part) {
        elements.push(part);
        joinParticipant(figure.getAttribute('name'), part);
      }
    } else if (classes.contains('rect')) {
      const fill = toHexColor(element.getAttribute('fill') ?? '') ?? FILLS.mutedSurface;
      elements.push(shape(BasicShapes.rectangle, measureShape(svg, element), { fill, strokeWidth: HAIRLINE }));
    } else if (element.matches('rect.actor')) {
      const actor = boxed(element, 'actor', BasicShapes.roundRectangle, FILLS.surface);
      elements.push(actor);
      joinParticipant(element.getAttribute('name'), actor);
    } else if (classes.contains('actor-line')) {
      const lifeline = line(endpoints(element as SVGLineElement), { strokeWidth: HAIRLINE, strokeStyle: StrokeStyle.dashed });
      elements.push(lifeline);
      joinParticipant(element.getAttribute('name'), lifeline);
    } else if (element.matches('rect.note')) {
      elements.push(boxed(element, 'noteText', BasicShapes.rectangle, FILLS.noteSurface));
    } else if (element.matches('rect[class^="activation"]')) {
      elements.push(shape(BasicShapes.rectangle, measureShape(svg, element), { fill: FILLS.accentSurface }));
    } else if (classes.contains('loopLine')) {
      elements.push(line(endpoints(element as SVGLineElement), { strokeWidth: HAIRLINE, strokeStyle: StrokeStyle.dashed }));
    } else if (classes.contains('labelBox')) {
      elements.push(shape(BasicShapes.rectangle, measureShape(svg, element), { fill: FILLS.mutedSurface, strokeWidth: HAIRLINE }));
    } else if (classes.contains('messageText')) {
      const text = pushText(element);
      if (text) messageTexts.push(text);
    } else if (isMessage) {
      const path = element instanceof SVGPathElement
        ? readPath(svg, element)
        : { points: endpoints(element as SVGLineElement) as Point[], curved: false };
      const start = lineEnd(path.points, endType(element, 'marker-start'));
      const end = lineEnd([...path.points].reverse(), endType(element, 'marker-end'));
      const message = line(path.points, {
        curved: path.curved,
        source: { marker: start.marker },
        target: { marker: end.marker },
        ...(classes.contains('messageLine1') ? { strokeStyle: StrokeStyle.dashed } : {}),
      });
      const extras = [...start.extras, ...end.extras];
      elements.push(message, ...extras);
      if (messageTexts.length + extras.length > 0) groups.push(group([message, ...messageTexts, ...extras]));
      messageTexts = [];
    } else if (classes.contains('sequenceNumber')) {
      const label = readLabel(svg, element);
      if (!label) continue;
      const [x, y] = centerOf(label.rect);
      const width = Math.max(NUMBER_BADGE_SIZE, label.rect.width + TEXT_MARGIN);
      const rect = {
        x: x - width / 2,
        y: y - NUMBER_BADGE_SIZE / 2,
        width,
        height: NUMBER_BADGE_SIZE,
      };
      const leaves = label.leaves.map((leaf) => ({ ...leaf, 'font-size': '12' }));
      badges.push(shape(FlowchartSymbols.terminal, rect, {}, { ...label, leaves }));
    } else if (element.matches('text.text, text.loopText, text.labelText')) {
      pushText(element);
    }
  }

  for (const members of participants.values()) groups.push(group(members));

  return { elements: [...elements, ...badges, ...groups], warnings: [] };
}

function convertFigurePart(svg: SVGSVGElement, element: SVGGraphicsElement): PlaitElement | null {
  if (element instanceof SVGTextElement) {
    const label = readLabel(svg, element);
    return label && textBlock(label);
  }
  if (element instanceof SVGLineElement) {
    const { x1, y1, x2, y2 } = element;
    return line([
      [x1.baseVal.value, y1.baseVal.value],
      [x2.baseVal.value, y2.baseVal.value],
    ]);
  }
  if (element instanceof SVGPathElement) {
    const { points, curved } = readPath(svg, element);
    return points.length > 1 ? line(points, { curved }) : null;
  }
  const kind = element instanceof SVGCircleElement ? BasicShapes.ellipse : BasicShapes.rectangle;
  return shape(kind, measureShape(svg, element));
}
