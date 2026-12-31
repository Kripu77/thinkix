import { isToolUIPart, type UIMessage } from 'ai';
import type { UseConnectorInput, UseConnectorOutput } from '@thinkix/ai';
import type { Link } from '@thinkix/plait-utils';
import type { ConnectorId } from '@/features/connectors/catalog';
import { isUse } from './connector-parts';

export const SOURCE_TAG = 'source-chip';

interface Answer {
  input: Record<string, unknown>;
  text: string;
}

const SITES: [ConnectorId, RegExp][] = [
  ['github', /^https:\/\/github\.com\//],
  ['linear', /^https:\/\/linear\.app\//],
  ['notion', /^https:\/\/app\.notion\.com\//],
  ['confluence', /^https:\/\/[\w-]+\.atlassian\.net\/wiki\//],
  ['jira', /^https:\/\/[\w-]+\.atlassian\.net\//],
  ['granola', /^https:\/\/(?:app|notes)\.granola\.ai\//],
  ['posthog', /^https:\/\/(?:us|eu)\.posthog\.com\//],
];

export const findAppOf = (url: string) => SITES.find(([, site]) => site.test(url))?.[0];

const NOTION_ID = /^[0-9a-f]{8,32}$/;
const NOTION_PAGE = /https:\/\/app\.notion\.com\/p\/([0-9a-f]{32})/g;
const LINEAR_ID = /^[A-Z0-9]+-\d+$/;
const GITHUB_ID = /^([\w.-]+\/[\w.-]+)(?:#(\d+)|\/(.+))?$/;
const WRITTEN_TAG = new RegExp(`<(?=/?${SOURCE_TAG})`, 'gi');
const CODE = /```[\s\S]*?(?:```|$)|~~~[\s\S]*?(?:~~~|$)|`[^`\n]*`/;
const CITED = /\[((?:[^\][\n]|\[[^\][\n]*\])+)\]\((@?)((?:[^()\n]|\([^()\n]*\))+)\)/;
const CODE_OR_CITED = new RegExp(`${CODE.source}|${CITED.source}`, 'g');
const ADDRESS = /^https:\/\/(?:github\.com\/([^?]+)|(?:linear\.app|app\.notion\.com)\/.*?([A-Z0-9]+-\d+|[0-9a-f]{32})\b.*)$/;
const NOT_A_FILE = /^(?:blob|commit|pull|tree|releases)\//;

function readAnswers(messages: UIMessage[], app: ConnectorId): Answer[] {
  const uses = messages.flatMap(({ parts }) => parts.filter(isToolUIPart).filter(isUse));
  return uses.flatMap((part) => {
    const { tool = '', input = {} } = (part.input ?? {}) as Partial<UseConnectorInput>;
    const { text, isError } = (part.output ?? {}) as Partial<UseConnectorOutput>;
    return text && !isError && tool.startsWith(`${app}/`) ? [{ input, text }] : [];
  });
}

function readTitle(text: string, near: RegExp): string | undefined {
  const at = text.search(near);
  const start = Math.max(text.lastIndexOf('{', at), text.lastIndexOf('}', at)) + 1;
  const [item] = text.slice(start).split(/[{}]/, 1);
  const title = at < 0 ? undefined : /"title":\s*("(?:[^"\\]|\\.)*")/.exec(item)?.[1];
  try {
    return title && JSON.parse(title);
  } catch {
    return undefined;
  }
}

function findPage(id: string, messages: UIMessage[]): Link | undefined {
  const text = readAnswers(messages, 'notion').map((answer) => answer.text).join('\n');
  const pages = new Set([...text.matchAll(NOTION_PAGE)].filter(([, page]) => page.startsWith(id)).map(([url]) => url));
  const [url] = pages;
  return pages.size === 1 ? { url, title: readTitle(text, new RegExp(`"url":\\s*"${url}`)) } : undefined;
}

function findIssue(id: string, messages: UIMessage[]): Link | undefined {
  const text = readAnswers(messages, 'linear').map((answer) => answer.text).join('\n');
  if (!new RegExp(`\\b${id}\\b`).test(text)) return undefined;
  const [url] = new RegExp(`https://linear\\.app/[\\w-]+/issue/${id}\\b`).exec(text) ?? [`https://linear.app/issue/${id}`];
  const title = new RegExp(`title: (.+)\\n\\s*identifier: ${id}\\b`).exec(text)?.[1];
  return { url, title: title ?? id };
}

function findOnGitHub(id: string, messages: UIMessage[]): Link | undefined {
  const [, place, number, path] = GITHUB_ID.exec(id) ?? [];
  if (!place) return undefined;
  const answers = readAnswers(messages, 'github').filter(
    ({ input, text }) => `${input.owner}/${input.repo}` === place || text.includes(place),
  );
  const site = `https://github.com/${place}`;
  if (number) {
    const listed = new RegExp(`(?:"number":\\s*|${place}/(?:issues|pull)/)${number}\\b`);
    const isRead = ({ input, text }: Answer) =>
      [input.issue_number, input.pullNumber].includes(Number(number)) || listed.test(text);
    const answer = answers.find(isRead);
    return answer && { url: `${site}/issues/${number}`, title: readTitle(answer.text, listed) ?? id };
  }
  const isRead = !path || answers.some(({ input, text }) => input.path === path || text.includes(path));
  if (answers.length === 0 || !isRead) return undefined;
  if (!path) return { url: site, title: id };
  const file = NOT_A_FILE.test(path) ? path : `blob/HEAD/${path}`;
  const url = `${site}/${encodeURI(file).replace(/[?#]/g, encodeURIComponent)}`;
  // A path with .. in it would open another place.
  return new URL(url).href === url ? { url, title: id } : undefined;
}

function decode(path: string): string {
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
}

function readId(address: string): string {
  const [, place, id] = ADDRESS.exec(address) ?? [];
  if (!place) return id ?? address;
  return decode(place.replace(/\/(?:issues|pull)\/(\d+)$/, '#$1').replace('/blob/HEAD/', '/'));
}

function findAddress(url: string, messages: UIMessage[]): Link | undefined {
  const app = findAppOf(url);
  const isRead = app && readAnswers(messages, app).some(({ text }) => text.match(/https:\/\/[^\s"'<>()\\]+/g)?.includes(url));
  return isRead ? { url } : undefined;
}

export function findSource(reference: string, messages: UIMessage[]): Link | undefined {
  const id = readId(reference);
  const pageId = id.replaceAll('-', '');
  if (NOTION_ID.test(pageId)) return findPage(pageId, messages);
  if (LINEAR_ID.test(id)) return findIssue(id, messages);
  return findOnGitHub(id, messages) ?? findAddress(reference, messages);
}

const escapeHtml = (text: string) => text.replace(/[&"<>|]/g, (sign) => `&#${sign.charCodeAt(0)};`);

type Cite = (words: string, source: Link | undefined, isId: boolean) => string | undefined;

export function citeSources(text: string, messages: UIMessage[]): string {
  const rewrite = (reply: string, cite: Cite) =>
    reply.replace(CODE_OR_CITED, (written: string, words?: string, mark?: string, reference?: string) =>
      words && reference ? (cite(words, findSource(reference, messages), mark === '@') ?? written) : written,
    );
  const known = rewrite(text, (words, source, isId) => (isId && !source ? words : undefined));
  // Only a source that was really read may look like one.
  return rewrite(known.replace(WRITTEN_TAG, '&lt;'), (words, source) =>
    source && `<${SOURCE_TAG} href="${escapeHtml(source.url)}" title="${escapeHtml(source.title ?? words)}">${words}</${SOURCE_TAG}>`,
  );
}
