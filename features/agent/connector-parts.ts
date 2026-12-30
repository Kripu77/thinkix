import { getToolName, isToolUIPart, type DynamicToolUIPart, type ToolUIPart, type UIMessage } from 'ai';
import type { UseConnectorInput, UseConnectorOutput } from '@thinkix/ai';

type Part = UIMessage['parts'][number];
type ToolPart = ToolUIPart | DynamicToolUIPart;

export interface Lookup {
  app?: string;
}

const LOOKUP = /^(?:(?:ls|cat)\s+\/?connectors(?:\/([\w-]*)|\s|$)|grep\s.*\s\/?connectors\/([\w-]*))/;

function matchLookup(part: ToolPart) {
  const command = (part.input as { command?: unknown } | undefined)?.command;
  return getToolName(part) === 'run' && typeof command === 'string' ? LOOKUP.exec(command.trim()) : null;
}

export function readLookup(part: ToolPart): Lookup | undefined {
  const match = matchLookup(part);
  return match ? { app: match.slice(1).find(Boolean) } : undefined;
}

export const isUse = (part: ToolPart) => getToolName(part) === 'use_connector';

function readNeededApp(part: Part): string | undefined {
  if (!isToolUIPart(part) || !isUse(part)) return undefined;
  const { needs } = (part.output ?? {}) as Partial<UseConnectorOutput>;
  return needs && (part.input as UseConnectorInput).tool.split('/')[0];
}

export function isRepeated(parts: Part[], index: number): boolean {
  const part = parts[index];
  if (!isToolUIPart(part)) return false;
  const later = parts.slice(index + 1);
  if (matchLookup(part)) {
    const next = later.find(isToolUIPart);
    return next !== undefined && matchLookup(next) !== null;
  }
  const app = readNeededApp(part);
  return app !== undefined && later.some((candidate) => readNeededApp(candidate) === app);
}
