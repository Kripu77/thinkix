import { StrokeStyle } from '@plait/common';
import { z } from 'zod';

const FARTHEST = 1e6;
const THICKEST = 100;
const LARGEST_FONT = 2000;

const position = z.number().min(-FARTHEST).max(FARTHEST);
const point = z.tuple([position, position]);

const base = z.object({
  id: z.string(),
  x: position,
  y: position,
  width: position,
  height: position,
  angle: position.default(0),
  strokeColor: z.string().catch('#1e1e1e'),
  backgroundColor: z.string().catch('transparent'),
  fillStyle: z.string().catch('solid'),
  strokeStyle: z.enum(StrokeStyle).catch(StrokeStyle.solid),
  strokeWidth: z.number().min(0).max(THICKEST).catch(2),
  opacity: z.number().min(0).max(100).catch(100),
  roundness: z.unknown().optional(),
  groupIds: z.array(z.string()).default([]),
  frameId: z.string().nullish(),
  link: z.string().nullish(),
  locked: z.boolean().default(false),
});

const text = base.extend({
  type: z.enum(['text']),
  text: z.string(),
  originalText: z.string().nullish(),
  fontSize: z.number().min(1).max(LARGEST_FONT),
  fontFamily: z.number().optional().catch(undefined),
  textAlign: z.string().catch('left'),
  verticalAlign: z.string().catch('top'),
  containerId: z.string().nullish(),
  autoResize: z.boolean().catch(true),
  labelPosition: z.number().min(0).max(1).catch(0.5),
});

const binding = z.object({ elementId: z.string(), mode: z.string().optional() }).nullish();

const line = base.extend({
  type: z.enum(['arrow', 'line']),
  points: z.array(point).min(2),
  startBinding: binding,
  endBinding: binding,
  startArrowhead: z.string().nullish(),
  endArrowhead: z.string().nullish(),
  elbowed: z.boolean().default(false),
});

const image = base.extend({
  type: z.enum(['image']),
  fileId: z.string().nullish(),
  scale: point.default([1, 1]),
  crop: z
    .object({
      x: position,
      y: position,
      width: position.positive(),
      height: position.positive(),
      naturalWidth: position.positive(),
      naturalHeight: position.positive(),
    })
    .nullish(),
});

const box = base.extend({ type: z.enum(['rectangle', 'ellipse', 'diamond', 'stickynote']), created: z.unknown().optional() });

const embed = base.extend({ type: z.enum(['embeddable']) });

const ink = base.extend({
  type: z.enum(['freedraw']),
  points: z.array(point).min(1),
  strokeOptions: z.object({ variability: z.string().optional() }).nullish(),
});

const frame = base.extend({ type: z.enum(['frame', 'magicframe']), name: z.string().nullish() });

const item = z.discriminatedUnion('type', [box, embed, ink, frame, text, line, image]);

const KINDS = item.options.flatMap(({ shape }): string[] => shape.type.options);

const drawing = z.object({
  elements: z.array(z.looseObject({ type: z.string(), isDeleted: z.boolean().optional() })),
  files: z.record(z.string(), z.object({ dataURL: z.string() })).default({}),
  appState: z.object({ viewBackgroundColor: z.string().nullish() }).optional(),
});

export type Item = z.infer<typeof item>;
export type BoxItem = z.infer<typeof box>;
export type EmbedItem = z.infer<typeof embed>;
export type InkItem = z.infer<typeof ink>;
export type FrameItem = z.infer<typeof frame>;
export type TextItem = z.infer<typeof text>;
export type LineItem = z.infer<typeof line>;
export type ImageItem = z.infer<typeof image>;
export type Pictures = z.infer<typeof drawing>['files'];

const isOneOf = <Kind extends Item>({ shape }: { shape: { type: z.ZodEnum } }) => {
  const kinds: unknown[] = shape.type.options;
  return (value: Item): value is Kind => kinds.includes(value.type);
};

export const isBox = isOneOf<BoxItem>(box);
export const isLine = isOneOf<LineItem>(line);
export const isFrameItem = isOneOf<FrameItem>(frame);

function isVisible(value: Item): boolean {
  if (value.type === 'text') return value.text.trim() !== '';
  return isLine(value) || value.type === 'freedraw' || (value.width > 0 && value.height > 0);
}

export function readDrawing(data: unknown) {
  const { data: read } = drawing.safeParse(data);
  const present = read?.elements.filter(({ isDeleted }) => !isDeleted);
  const known = present?.filter(({ type }) => KINDS.includes(type));
  const { data: items } = z.array(item).safeParse(known);
  if (!read || !present || !items) throw new Error('This drawing is damaged: some items are not valid.');
  return {
    items: items.filter(isVisible),
    pictures: read.files,
    background: read.appState?.viewBackgroundColor,
    unknownCount: present.length - items.length,
  };
}
