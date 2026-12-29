import type { PlaitElement } from '@plait/core';

const URL_KEYS = ['url', 'href', 'src'];
const EXECUTABLE_URL = /^(javascript|vbscript|data(?!:image\/)):/i;

const COLOR_KEY = /^fill$|color$/i;
// A colour can fetch an address through url(), even an escaped one.
const COLOR_ARGS = String.raw`[\w\s#%.,/+-]*`;
const COLOR_FUNCTION = String.raw`(?:rgb|hsl|hwb|lab|lch|oklab|oklch|color)a?\(${COLOR_ARGS}\)`;
const COLOR_MIX = String.raw`color-mix\(${COLOR_ARGS}(?:[\s,]${COLOR_FUNCTION}${COLOR_ARGS}){0,2}\)`;
const PLAIN_COLOR = new RegExp(String.raw`^(?:#?[\w-]*|${COLOR_FUNCTION}|${COLOR_MIX})$`, 'i');

type UnknownRecord = Record<string, unknown>;

export function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isPoint(value: unknown): boolean {
  return Array.isArray(value) && value.length === 2 && value.every(Number.isFinite);
}

function isElement(value: unknown): value is PlaitElement {
  if (!isRecord(value) || typeof value.id !== 'string' || !value.id) return false;
  const { points, children, offset } = value;
  return (
    (points === undefined || (Array.isArray(points) && points.every(isPoint))) &&
    (offset === undefined || isPoint(offset)) &&
    (children === undefined || (Array.isArray(children) && children.every(isElement)))
  );
}

export function isTopLevelElement(value: unknown): value is PlaitElement {
  if (!isElement(value) || typeof value.type !== 'string') return false;
  if (value.type === 'arrow-line' && !(isRecord(value.source) && isRecord(value.target))) return false;
  return value.type === 'group' || Boolean(value.points?.length);
}

export function isPlainColor(value: string): boolean {
  return PLAIN_COLOR.test(value.trim());
}

export function dropUnsafeColors<Value>(value: Value): Value {
  const isUnsafe = (key: string, entry: unknown) =>
    typeof entry === 'string' && COLOR_KEY.test(key) && !isPlainColor(entry);
  return JSON.parse(JSON.stringify(value, (key, entry) => (isUnsafe(key, entry) ? undefined : entry)));
}

export function hasUnsafeUrl(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(hasUnsafeUrl);
  if (!isRecord(value)) return false;
  return Object.entries(value).some(([key, entry]) => {
    if (typeof entry !== 'string') return hasUnsafeUrl(entry);
    if (COLOR_KEY.test(key)) return !isPlainColor(entry);
    // Browsers skip control characters and spaces when they read a scheme.
    return URL_KEYS.includes(key) && EXECUTABLE_URL.test(entry.replace(/[\s\p{Cc}]/gu, ''));
  });
}
