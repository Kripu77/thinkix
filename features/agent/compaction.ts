import { isTextUIPart, type TextUIPart, type UIMessage } from 'ai';

type Part = UIMessage['parts'][number];
type CompactionPart = TextUIPart & Required<Pick<TextUIPart, 'providerMetadata'>>;

export const isCompaction = (part: Part): part is CompactionPart =>
  isTextUIPart(part) && part.providerMetadata?.anthropic?.type === 'compaction';

const isSummary = (part: Part) => isCompaction(part) && part.text !== '';

export function dropSummarised(messages: UIMessage[]): UIMessage[] {
  const index = messages.findLastIndex(({ parts }) => parts.some(isSummary));
  if (index === -1) return messages;
  const { parts, ...message } = messages[index];
  return [{ ...message, parts: parts.slice(parts.findLastIndex(isSummary)) }, ...messages.slice(index + 1)];
}
