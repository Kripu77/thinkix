'use client';

import { getToolName, type DynamicToolUIPart, type ToolUIPart } from 'ai';
import {
  CaretRightIcon,
  CopyIcon,
  CursorIcon,
  FolderIcon,
  GlobeIcon,
  type Icon as PhosphorIcon,
  MagnifyingGlassIcon,
  PencilSimpleIcon,
  PlusIcon,
  StackIcon,
  TerminalIcon,
  TrashIcon,
  WarningCircleIcon,
} from '@phosphor-icons/react';
import { cn } from '@thinkix/ui';
import { useBoardStore } from '@thinkix/storage';
import type { WebSearchToolOutput } from '@thinkix/ai/tools';
import type { RunToolOutput } from '../tools/result-types';
import { DiagramPreview } from './DiagramPreview';
import { WebSearchResults } from './WebSearchResults';
import { Shimmer } from './ai-elements/shimmer';

type ToolPart = ToolUIPart | DynamicToolUIPart;

interface Activity {
  Icon: PhosphorIcon;
  running: string;
  done: string;
}

const COMMANDS: Record<string, Activity> = {
  ls: { Icon: StackIcon, running: 'Looking at the board', done: 'Looked at the board' },
  cat: { Icon: MagnifyingGlassIcon, running: 'Reading an element', done: 'Read an element' },
  grep: { Icon: MagnifyingGlassIcon, running: 'Searching the board', done: 'Searched the board' },
  pwd: { Icon: FolderIcon, running: 'Checking the board', done: 'Checked the board' },
  cd: { Icon: FolderIcon, running: 'Switching board', done: 'Switched board' },
  mkdir: { Icon: PlusIcon, running: 'Creating a board', done: 'Created a board' },
  rmdir: { Icon: TrashIcon, running: 'Deleting a board', done: 'Deleted a board' },
  touch: { Icon: PlusIcon, running: 'Adding an element', done: 'Added an element' },
  write: { Icon: PlusIcon, running: 'Drawing', done: 'Drew a diagram' },
  cp: { Icon: CopyIcon, running: 'Duplicating', done: 'Duplicated an element' },
  patch: { Icon: PencilSimpleIcon, running: 'Editing', done: 'Edited an element' },
  rm: { Icon: TrashIcon, running: 'Deleting elements', done: 'Deleted elements' },
  select: { Icon: CursorIcon, running: 'Selecting', done: 'Selected elements' },
};
const WEB_SEARCH: Activity = { Icon: GlobeIcon, running: 'Searching the web', done: 'Searched the web' };
const UNKNOWN: Activity = { Icon: TerminalIcon, running: 'Working', done: 'Done' };

const DIAGRAM_COMMAND = /^write\s+(mermaid|mindmap)\s+(["'])([\s\S]+)\2/;

function getCommand(part: ToolPart): string {
  const command = (part.input as { command?: unknown } | undefined)?.command;
  return typeof command === 'string' ? command.trim() : '';
}

function getActivity(part: ToolPart, command: string): Activity {
  if (getToolName(part) === 'web_search') return WEB_SEARCH;
  return COMMANDS[command.split(/\s/, 1)[0]] ?? UNKNOWN;
}

function getFailure(part: ToolPart): string | undefined {
  if (part.state === 'output-error') return part.errorText;
  if (part.state !== 'output-available') return undefined;
  const { exitCode, text, error } = part.output as Partial<RunToolOutput & WebSearchToolOutput>;
  return error ?? (exitCode ? text?.replace(/^\[error\]\s*/, '') : undefined);
}

function ToolDetails({ part, command }: { part: ToolPart; command: string }) {
  if (getToolName(part) === 'web_search') return <WebSearchResults output={part.output} />;
  return (
    <pre className="max-h-60 overflow-auto rounded-md bg-muted px-3 py-2 font-mono text-2xs whitespace-pre-wrap">
      {[command, (part.output as RunToolOutput | undefined)?.text].filter(Boolean).join('\n\n')}
    </pre>
  );
}

export function AgentToolRenderer({ part }: { part: ToolPart }) {
  const theme = useBoardStore((state) => state.currentBoard?.theme);
  const command = getCommand(part);
  const { Icon, running, done } = getActivity(part, command);
  const isRunning = part.state === 'input-streaming' || part.state === 'input-available';
  const failure = getFailure(part);
  const [, diagramType, , diagram] = command.replaceAll('\\n', '\n').match(DIAGRAM_COMMAND) ?? [];

  if (isRunning) {
    return (
      <div className="flex h-7 items-center gap-2 text-xs" data-testid="agent-tool-row">
        <Icon className="size-3.5 shrink-0 text-muted-foreground" />
        <Shimmer>{running}</Shimmer>
      </div>
    );
  }

  return (
    <div className="flex w-full flex-col gap-1.5" data-testid="agent-tool-row">
      <details className="group">
        <summary
          className={cn(
            'flex min-h-7 cursor-pointer list-none items-center gap-2 rounded-sm text-xs text-muted-foreground outline-none transition-colors duration-150 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden',
            failure && 'text-destructive hover:text-destructive',
          )}
        >
          {failure ? <WarningCircleIcon className="size-3.5 shrink-0" /> : <Icon className="size-3.5 shrink-0" />}
          <span className="line-clamp-2">
            {failure ?? ((part.output as Partial<RunToolOutput> | undefined)?.summary || done)}
          </span>
          <CaretRightIcon className="size-3.5 shrink-0 transition-transform duration-150 group-open:rotate-90" />
        </summary>
        <div className="pt-1.5">
          <ToolDetails command={command} part={part} />
        </div>
      </details>
      {diagram && !failure && (
        <DiagramPreview content={diagram} theme={theme} type={diagramType as 'mermaid' | 'mindmap'} />
      )}
    </div>
  );
}
