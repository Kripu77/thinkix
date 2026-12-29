import type { PlaitElement } from '@plait/core';

const URL_KEYS = ['url', 'href', 'src'];
const EXECUTABLE_URL = /^(javascript|vbscript|data(?!:image\/)):/i;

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

export function hasUnsafeUrl(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(hasUnsafeUrl);
  if (!isRecord(value)) return false;
  return Object.entries(value).some(([key, entry]) =>
    typeof entry === 'string'
      ? // Browsers skip control characters and spaces when they read a scheme.
        URL_KEYS.includes(key) && EXECUTABLE_URL.test(entry.replace(/[\s\p{Cc}]/gu, ''))
      : hasUnsafeUrl(entry),
  );
}
