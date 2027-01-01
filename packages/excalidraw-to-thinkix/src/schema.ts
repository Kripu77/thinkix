import { StrokeStyle } from '@plait/common';
import { z } from 'zod';

const FARTHEST = 1e6;
const THICKEST = 100;
const LARGEST_FONT = 2000;
const DEFAULT_FONT = 20;
const MOST_POINTS = 50_000;

const position = z.number().min(-FARTHEST).max(FARTHEST);
const point = z.tuple([position, position]);
const path = z.array(point).max(MOST_POINTS).catch([]);

const base = z.object({
  id: z.string(),
  x: position,
  y: position,
  width: position,
  height: position,
  angle: position.catch(0),
  strokeColor: z.string().catch('#1e1e1e'),
  backgroundColor: z.string().catch('transparent'),
  fillStyle: z.string().catch('solid'),
  strokeStyle: z.enum(StrokeStyle).catch(StrokeStyle.solid),
  strokeWidth: z.number().min(0).max(THICKEST).catch(2),
  opacity: z.number().min(0).max(100).catch(100),
  roughness: z.number().catch(1),
  roundness: z.unknown().optional(),
  groupIds: z.array(z.string()).catch([]),
  frameId: z.string().nullish(),
  link: z.string().nullish(),
  locked: z.boolean().catch(false),
});

const text = base.extend({
  type: z.enum(['text']),
  text: z.string(),
  originalText: z.string().nullish(),
  fontSize: z.number().catch(DEFAULT_FONT).transform((size) => Math.min(Math.max(size, 1), LARGEST_FONT)),
  fontFamily: z.number().optional().catch(undefined),
  textAlign: z.string().catch('left'),
  verticalAlign: z.string().catch('top'),
  containerId: z.string().nullish(),
  autoResize: z.boolean().catch(true),
  labelPosition: z.number().min(0).max(1).catch(0.5),
});

const binding = z.object({ elementId: z.string(), mode: z.string().optional() }).nullish().catch(null);

const line = base.extend({
  type: z.enum(['arrow', 'line']),
  points: path,
  startBinding: binding,
  endBinding: binding,
  startArrowhead: z.string().nullish(),
  endArrowhead: z.string().nullish(),
  elbowed: z.boolean().catch(false),
});

const image = base.extend({
  type: z.enum(['image']),
  fileId: z.string().nullish(),
  scale: point.catch([1, 1]),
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
  points: path,
  strokeOptions: z.object({ variability: z.string().optional() }).nullish(),
});

const frame = base.extend({ type: z.enum(['frame', 'magicframe']), name: z.string().nullish() });

const item = z.discriminatedUnion('type', [box, embed, ink, frame, text, line, image]);

const KINDS = item.options.flatMap(({ shape }): string[] => shape.type.options);

const drawing = z.object({
  elements: z.array(z.looseObject({ type: z.string(), isDeleted: z.boolean().nullish() })),
  files: z.record(z.string(), z.object({ dataURL: z.string() }).optional().catch(undefined)).catch({}),
  appState: z.object({ viewBackgroundColor: z.string().nullish() }).optional().catch(undefined),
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

const isBlank = (value: Item) => value.type === 'text' && value.text.trim() === '';

function canDraw(value: Item): boolean {
  if (isLine(value)) return value.points.length > 1;
  if (value.type === 'freedraw') return value.points.length > 0;
  return value.type === 'text' || (value.width > 0 && value.height > 0);
}

function readOldFields(old: Record<string, unknown>) {
  return {
    ...(old.type === 'arrow' && { endArrowhead: 'arrow' }),
    ...old,
    type: old.type === 'draw' ? 'line' : old.type,
    roundness: old.roundness ?? old.strokeSharpness === 'round',
    fontSize: old.fontSize ?? parseFloat(String(old.font)),
  };
}

export function readDrawing(data: unknown) {
  const { data: read } = drawing.safeParse(data);
  const present = read?.elements.filter(({ isDeleted }) => !isDeleted).map(readOldFields);
  const known = present?.filter(({ type }) => KINDS.includes(String(type)));
  const { data: items } = z.array(item).safeParse(known);
  if (!read || !present || !items) throw new Error('This drawing is damaged: some items are not valid.');
  const drawable = items.filter(canDraw);
  return {
    items: drawable.filter((value) => !isBlank(value)),
    brokenCount: items.length - drawable.length,
    pictures: read.files,
    background: read.appState?.viewBackgroundColor,
    unknownCount: present.length - items.length,
  };
}
