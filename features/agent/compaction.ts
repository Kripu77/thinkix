import { isTextUIPart, type TextUIPart, type UIMessage } from 'ai';

type Part = UIMessage['parts'][number];
type CompactionPart = TextUIPart & Required<Pick<TextUIPart, 'providerMetadata'>>;

// Claude's summary can repeat the system prompt, so never show it.
export const isCompaction = (part: Part): part is CompactionPart =>
  isTextUIPart(part) && part.providerMetadata?.anthropic?.type === 'compaction';

// A summary without text failed, so Claude still needs what came before.
const isSummary = (part: Part) => isCompaction(part) && part.text !== '';

export function dropSummarised(messages: UIMessage[]): UIMessage[] {
  const index = messages.findLastIndex(({ parts }) => parts.some(isSummary));
  if (index === -1) return messages;
  const { parts, ...message } = messages[index];
  return [{ ...message, parts: parts.slice(parts.findLastIndex(isSummary)) }, ...messages.slice(index + 1)];
}
