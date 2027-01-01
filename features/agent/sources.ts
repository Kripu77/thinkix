import { isToolUIPart, type UIMessage } from 'ai';
import type { UseConnectorInput, UseConnectorOutput } from '@thinkix/ai';
import type { WebSearchToolOutput } from '@thinkix/ai/tools';
import { readAddress } from '@thinkix/plait-utils';
import { ADDRESSES, findAppOf } from '@/features/connectors/addresses';
import { isUse } from './connector-parts';

export const SOURCE_TAG = 'source-chip';

const WRITTEN_TAG = new RegExp(`<(?=/?${SOURCE_TAG})`, 'gi');
const CODE = /```[\s\S]*?(?:```|$)|~~~[\s\S]*?(?:~~~|$)|`[^`\n]*`/;
const CITED = /\[((?:[^\][\n]|\[[^\][\n]*\])+)\]\((@?)((?:[^()\n]|\([^()\n]*\))+)\)/;
const CODE_OR_CITED = new RegExp(`${CODE.source}|${CITED.source}`, 'g');

function readAnswers(messages: UIMessage[], app = ''): string {
  const uses = messages.flatMap(({ parts }) => parts.filter(isToolUIPart).filter(isUse));
  const answers = uses.flatMap((part) => {
    const { tool = '', input } = (part.input ?? {}) as Partial<UseConnectorInput>;
    const { text, isError } = (part.output ?? {}) as Partial<UseConnectorOutput>;
    return text && !isError && tool.startsWith(app) ? [JSON.stringify(input), text] : [];
  });
  return answers.join('\n');
}

function readFoundPages(messages: UIMessage[]): string {
  const searches = messages.flatMap(({ parts }) => parts.filter(({ type }) => type === 'tool-web_search').filter(isToolUIPart));
  const pages = searches.flatMap(({ output }) => (output as Partial<WebSearchToolOutput> | undefined)?.results ?? []);
  return pages.map(({ url }) => url).join('\n');
}

const escapeSigns = (text: string) => text.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&');

const hasAddress = (text: string, address: string) => new RegExp(`${escapeSigns(address)}[.,;\\]}]*(?:[\\s"'<>()\\\\]|$)`).test(text);

const hasWord = (text: string, word: string) => new RegExp(`(?<![\\w-])${escapeSigns(word)}(?![\\w-])`).test(text);

function readWords(address: string, pattern: string): string[] {
  const [, ...words] = new RegExp(`^${pattern.split(/\{\w+\}/).map(escapeSigns).join('(.+?)')}$`).exec(address) ?? [];
  try {
    return words.map(decodeURIComponent);
  } catch {
    return [];
  }
}

function isBuiltFromAnswers(address: string, messages: UIMessage[]): boolean {
  const app = findAppOf(address);
  const { unsent = [] } = app ? ADDRESSES[app] : {};
  const answers = readAnswers(messages, `${app}/`);
  return unsent.some((pattern) => {
    const words = readWords(address, pattern);
    return words.length > 0 && words.every((word) => hasWord(answers, word));
  });
}

export function findSource(reference: string, messages: UIMessage[]): string | undefined {
  const address = readAddress(reference.replaceAll(' ', '%20'));
  if (!address) return undefined;
  const isSent = hasAddress(`${readAnswers(messages)}\n${readFoundPages(messages)}`, reference);
  return isSent || isBuiltFromAnswers(address, messages) ? address : undefined;
}

const escapeHtml = (text: string) => text.replace(/[&"<>|]/g, (sign) => `&#${sign.charCodeAt(0)};`);

type Cite = (words: string, source: string | undefined, isMarked: boolean) => string | undefined;

export function citeSources(text: string, messages: UIMessage[]): string {
  const rewrite = (reply: string, cite: Cite) =>
    reply.replace(CODE_OR_CITED, (written: string, words?: string, mark?: string, reference?: string) =>
      words && reference ? (cite(words, findSource(reference, messages), mark === '@') ?? written) : written,
    );
  const known = rewrite(text, (words, source, isMarked) => (isMarked && !source ? words : undefined));
  // Only a source that was really read may look like one.
  return rewrite(known.replace(WRITTEN_TAG, '&lt;'), (words, source) =>
    source && `<${SOURCE_TAG} href="${escapeHtml(source)}">${words}</${SOURCE_TAG}>`,
  );
}
