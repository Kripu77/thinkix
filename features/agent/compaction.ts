import { isTextUIPart, type TextUIPart, type UIMessage } from 'ai';

type Part = UIMessage['parts'][number];
type CompactionPart = TextUIPart & Required<Pick<TextUIPart, 'providerMetadata'>>;

/** Claude's summary of the earlier chat. It can repeat the system prompt, so never show its text. */
export const isCompaction = (part: Part): part is CompactionPart =>
  isTextUIPart(part) && part.providerMetadata?.anthropic?.type === 'compaction';

// Without text the summary failed or was stopped, and Claude still needs everything before it.
const isSummary = (part: Part) => isCompaction(part) && part.text !== '';

/** Claude ignores everything before its last summary, so it is not worth sending. */
export function dropSummarised(messages: UIMessage[]): UIMessage[] {
  const index = messages.findLastIndex(({ parts }) => parts.some(isSummary));
  if (index === -1) return messages;
  const { parts, ...message } = messages[index];
  return [{ ...message, parts: parts.slice(parts.findLastIndex(isSummary)) }, ...messages.slice(index + 1)];
}
