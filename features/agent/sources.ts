import { isToolUIPart, type UIMessage } from 'ai';
import type { UseConnectorInput, UseConnectorOutput } from '@thinkix/ai';
import type { Link } from '@thinkix/plait-utils';
import { isUse } from './connector-parts';

export const SOURCE_TAG = 'source-chip';

interface Answer {
  app: string;
  input: Record<string, unknown>;
  text: string;
}

const NOTION_ID = /^[0-9a-f]{8,32}$/;
const NOTION_PAGE = /https:\/\/app\.notion\.com\/p\/([0-9a-f]{32})/g;
const LINEAR_ID = /^[A-Z0-9]+-\d+$/;
const GITHUB_ID = /^([\w.-]+\/[\w.-]+)(?:#(\d+)|\/(.+))?$/;
const WRITTEN_TAG = new RegExp(`<(?=/?${SOURCE_TAG})`, 'gi');
const CITED = /\[([^\][]+)\]\(@?([^\s()]+)\)/g;
const ADDRESS = /^https:\/\/(?:github\.com\/([^?]+)|(?:linear\.app|app\.notion\.com)\/.*?([A-Z0-9]+-\d+|[0-9a-f]{32})\b.*)$/;

function readAnswers(messages: UIMessage[], app: string): Answer[] {
  const uses = messages.flatMap(({ parts }) => parts.filter(isToolUIPart).filter(isUse));
  return uses.flatMap((part) => {
    const { tool = '', input = {} } = (part.input ?? {}) as Partial<UseConnectorInput>;
    const { text, isError } = (part.output ?? {}) as Partial<UseConnectorOutput>;
    return text && !isError && tool.startsWith(`${app}/`) ? [{ app, input, text }] : [];
  });
}

function readTitle(text: string, near: string): string | undefined {
  const [item = ''] = new RegExp(`[^{}]*${near}[^{}]*`).exec(text) ?? [];
  const title = /"title":\s*("(?:[^"\\]|\\.)*")/.exec(item)?.[1];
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
  return pages.size === 1 ? { url, title: readTitle(text, url) } : undefined;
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
    const listed = `(?:"number":\\s*|${place}/(?:issues|pull)/)${number}\\b`;
    const isRead = ({ input, text }: Answer) =>
      [input.issue_number, input.pullNumber].includes(Number(number)) || new RegExp(listed).test(text);
    const answer = answers.find(isRead);
    return answer && { url: `${site}/issues/${number}`, title: readTitle(answer.text, listed) ?? id };
  }
  const isRead = !path || answers.some(({ input, text }) => input.path === path || text.includes(path));
  if (answers.length === 0 || !isRead) return undefined;
  return { url: path ? `${site}/blob/HEAD/${encodeURI(path).replace(/[?#]/g, encodeURIComponent)}` : site, title: id };
}

const readReference = (written: string) => {
  const [, place, id] = ADDRESS.exec(written) ?? [];
  return id ?? place?.replace(/\/(?:issues|pull)\/(\d+)$/, '#$1').replace(/\/blob\/[^/]+/, '') ?? written;
};

export function findSource(reference: string, messages: UIMessage[]): Link | undefined {
  const pageId = reference.replaceAll('-', '');
  if (NOTION_ID.test(pageId)) return findPage(pageId, messages);
  if (LINEAR_ID.test(reference)) return findIssue(reference, messages);
  return findOnGitHub(reference, messages);
}

const escapeHtml = (text: string) => text.replace(/[&"<>]/g, (sign) => `&#${sign.charCodeAt(0)};`);

export function citeSources(text: string, messages: UIMessage[]): string {
  const find = (reference: string) => findSource(readReference(reference), messages);
  const known = text.replace(CITED, (written: string, words: string, reference: string) =>
    written.includes('](@') && !find(reference) ? words : written,
  );
  // Only a source that was really read may look like one.
  return known.replace(WRITTEN_TAG, '&lt;').replace(CITED, (written: string, words: string, reference: string) => {
    const source = find(reference);
    if (!source) return written;
    return `<${SOURCE_TAG} href="${escapeHtml(source.url)}" title="${escapeHtml(source.title ?? words)}">${words}</${SOURCE_TAG}>`;
  });
}
