import type { PlaitBoard, PlaitElement } from '@plait/core';
import { Text, type BaseText, type Element as SlateElement } from 'slate';
import { ICON_FONT } from '@thinkix/shared';
import { applyTextChange, getText, isIconLeaf } from './text-transforms';

export interface Link {
  url: string;
  title?: string;
  src?: string;
}

export type LinkLeaf = Link & BaseText;
type WordLeaf = BaseText & { 'font-size'?: string };

export const LINK_TEXT = '\ue288\u2002';

const MAX_ADDRESS_LENGTH = 2048;
const FULL_ADDRESS = /^(https?:\/\/|mailto:)[^\s/]\S*$/i;
const WITHOUT_SCHEME = /^www\.[^\s/]\S*$/i;
const BARE_SITE = /^[\p{L}\p{N}-]+(\.[\p{L}\p{N}-]+)+([/:?#]\S*)?$/u;

export function readAddress(text: string, canBeBare = false): string | null {
  const typed = text.trim();
  const isSite = WITHOUT_SCHEME.test(typed) || (canBeBare && BARE_SITE.test(typed));
  const address = isSite ? `https://${typed}` : typed;
  if (!FULL_ADDRESS.test(address) || !URL.canParse(address)) return null;
  const { href } = new URL(address);
  return href.length > MAX_ADDRESS_LENGTH ? null : href;
}

export function getSiteName(url: string): string {
  const { hostname, pathname } = new URL(url);
  return hostname.replace(/^www\./, '') || pathname;
}

const ICON_URL = /^data:image\/[\w.+-]+;base64,[\w+/=]+$/;
export const isIconUrl = (src?: string): src is string => src !== undefined && ICON_URL.test(src);

const isOptionalText = (value: unknown) => value === undefined || typeof value === 'string';

export function isLinkLeaf(node: unknown): node is LinkLeaf {
  if (!isIconLeaf(node)) return false;
  const { url, title, src } = node as Partial<LinkLeaf>;
  return typeof url === 'string' && isOptionalText(title) && isOptionalText(src);
}

export const canHoldLink = (board: PlaitBoard, element: PlaitElement) => Array.isArray(getText(element, board)?.children);

export function getLink(element: PlaitElement, board?: PlaitBoard): Link | undefined {
  const leaf = getText(element, board)?.children?.find(isLinkLeaf);
  const url = leaf && readAddress(leaf.url);
  return url ? { url, title: leaf.title, src: isIconUrl(leaf.src) ? leaf.src : undefined } : undefined;
}

const isWordLeaf = (node: unknown): node is WordLeaf => Text.isText(node) && !isLinkLeaf(node);

export const getWords = (text: SlateElement): string => text.children.filter(isWordLeaf).map((leaf) => leaf.text).join('');

export function withLink(text: SlateElement, link: Link | null, newWords?: string): SlateElement {
  const leaves = text.children.filter(isWordLeaf);
  const [first] = leaves;
  const words = newWords === undefined ? leaves : [{ ...first, text: newWords }];
  if (!link) return { ...text, children: words };
  const size = first?.['font-size'] && { 'font-size': first['font-size'] };
  const icon = { ...link, ...size, text: LINK_TEXT, 'font-family': ICON_FONT };
  return { ...text, children: [icon, ...words] };
}

export const createLinkText = (url: string) => withLink({ children: [{ text: getSiteName(url) }] } as SlateElement, { url });

export const setLink = (board: PlaitBoard, element: PlaitElement, link: Link | null, newWords?: string): void =>
  applyTextChange(board, [element], (text) => withLink(text, link, newWords));
