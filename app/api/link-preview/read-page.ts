import { fetchUntrustedUrl, readResponseWithSizeLimit } from '@ai-sdk/provider-utils';
import { readVideo } from '@thinkix/shared';
import { createGuardedFetch } from 'guarded-fetch';
import { Tokenizer, TokenizerMode, type Token } from 'parse5';

const MAX_BYTES = 512 * 1024;
const MAX_REDIRECTS = 3;
const MAX_TITLE_LENGTH = 300;
const TIMEOUT_MS = 5000;
const MAX_PARSE_MS = 200;
const PARTS = /[\s\S]{1,16384}/g;
const HEADERS = { 'User-Agent': 'Mozilla/5.0 (compatible; link preview)', Accept: 'text/html,image/*;q=0.9' };
const HTML = /^(text\/html|application\/xhtml\+xml)\b/i;
const ICON_LINK = /(^|\s)(icon|apple-touch-icon)(\s|$)/i;
const CHARSET = /charset=["']?([\w-]+)/i;

type VideoProblem = 'embedding' | 'private' | 'gone';

const TEXT_STATES: Partial<Record<string, Tokenizer['state']>> = {
  title: TokenizerMode.RCDATA,
  textarea: TokenizerMode.RCDATA,
  script: TokenizerMode.SCRIPT_DATA,
  style: TokenizerMode.RAWTEXT,
  svg: TokenizerMode.RAWTEXT,
};

export interface PagePreview {
  title?: string;
  icon?: string;
  problem?: VideoProblem;
}

const VIDEO_PROBLEMS: Partial<Record<number, VideoProblem>> = { 401: 'embedding', 403: 'private', 404: 'gone' };

// The other end can send brotli that harms an older Node.
const guardedFetch = createGuardedFetch({ blockedEncodings: ['br'] });

const open = (url: string, abortSignal: AbortSignal) =>
  fetchUntrustedUrl({ url, abortSignal, fetch: guardedFetch, headers: HEADERS, maxRedirects: MAX_REDIRECTS });

const getType = (response: Response) => response.headers.get('content-type') ?? '';

async function readStart({ body }: Response): Promise<Buffer> {
  const chunks: { bytes: Uint8Array; end: number }[] = [];
  for await (const bytes of body as unknown as AsyncIterable<Uint8Array>) {
    const end = (chunks.at(-1)?.end ?? 0) + bytes.length;
    chunks.push({ bytes, end });
    if (end >= MAX_BYTES) break;
  }
  return Buffer.concat(chunks.map(({ bytes }) => bytes)).subarray(0, MAX_BYTES);
}

function decode(bytes: Buffer, type: string): string {
  const [, charset = 'utf-8'] = CHARSET.exec(type) ?? CHARSET.exec(bytes.toString('latin1', 0, 1024)) ?? [];
  try {
    return new TextDecoder(charset).decode(bytes);
  } catch {
    return bytes.toString('utf-8');
  }
}

function readTags(html: string) {
  const tags: { name: string; attributes: Partial<Record<string, string>>; text: string[] }[] = [];
  const ignore = () => {};
  const addText = ({ chars }: Token.CharacterToken) => void tags.at(-1)?.text.push(chars);
  const tokenizer = new Tokenizer({}, {
    onStartTag: ({ tagName, attrs, selfClosing }) => {
      tags.push({ name: tagName, attributes: Object.fromEntries(attrs.map(({ name, value }) => [name, value])), text: [] });
      if (!selfClosing) tokenizer.state = TEXT_STATES[tagName] ?? tokenizer.state;
    },
    onEndTag: ({ tagName }) => void tags.push({ name: `/${tagName}`, attributes: {}, text: [] }),
    onCharacter: addText,
    onWhitespaceCharacter: addText,
    onNullCharacter: ignore,
    onComment: ignore,
    onDoctype: ignore,
    onEof: ignore,
  });

  const stopAt = performance.now() + MAX_PARSE_MS;
  for (const [part] of html.matchAll(PARTS)) {
    // Thousands of attributes on one tag would hold the server for seconds.
    if (performance.now() > stopAt) break;
    tokenizer.write(part, false);
  }
  tokenizer.write('', true);
  return tags;
}

function readHtml(html: string) {
  const tags = readTags(html);
  const title = tags.find(({ name, text }) => name === 'title' && text.join('').trim())?.text.join('')
    ?? tags.find(({ attributes }) => attributes.property === 'og:title')?.attributes.content;
  const links = tags.filter(({ name }) => name === 'link').map(({ attributes }) => attributes);
  const icons = links.filter(({ rel, href }) => href && ICON_LINK.test(rel ?? ''));
  const icon = icons.find(({ sizes }) => sizes?.includes('32x32')) ?? icons[0];
  return { title: title?.replace(/\s+/g, ' ').trim().slice(0, MAX_TITLE_LENGTH), iconAddress: icon?.href };
}

async function readIcon(url: string, signal: AbortSignal): Promise<string | undefined> {
  const response = await open(url, signal);
  const [type] = getType(response).split(';');
  if (!response.ok || !type.startsWith('image/')) return void response.body?.cancel();
  const bytes = await readResponseWithSizeLimit({ response, url, maxBytes: MAX_BYTES });
  return `data:${type};base64,${Buffer.from(bytes).toString('base64')}`;
}

async function readSite(url: string): Promise<PagePreview> {
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  const response = await open(url, signal);
  const type = getType(response);
  const isPage = response.ok && HTML.test(type);
  if (!isPage) await response.body?.cancel();

  const { title, iconAddress = '/favicon.ico' } = isPage ? readHtml(decode(await readStart(response), type)) : {};
  const pageUrl = response.url || url;
  if (!URL.canParse(iconAddress, pageUrl)) return { title };
  return { title, icon: await readIcon(new URL(iconAddress, pageUrl).href, signal).catch(() => undefined) };
}

async function readVideoPage(url: string): Promise<PagePreview> {
  const address = `https://www.youtube.com/oembed?${new URLSearchParams({ format: 'json', url })}`;
  const response = await open(address, AbortSignal.timeout(TIMEOUT_MS));
  const problem = VIDEO_PROBLEMS[response.status];
  if (!response.ok) await response.body?.cancel();
  if (problem) return { ...(await readSite(url)), problem };
  if (!response.ok) return {};
  const { title } = JSON.parse((await readStart(response)).toString());
  return { title: title.slice(0, MAX_TITLE_LENGTH) };
}

export const readPage = (url: string) => (readVideo(url) ? readVideoPage(url) : readSite(url));
