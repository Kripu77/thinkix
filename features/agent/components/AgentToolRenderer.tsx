'use client';

import { getToolName, type DynamicToolUIPart, type ToolUIPart } from 'ai';
import {
  ChatCircleIcon,
  CheckCircleIcon,
  CopyIcon,
  CornersOutIcon,
  CursorIcon,
  FolderIcon,
  GlobeIcon,
  type Icon as PhosphorIcon,
  MagnifyingGlassIcon,
  PencilSimpleIcon,
  PencilSimpleLineIcon,
  PlusIcon,
  StackIcon,
  TerminalIcon,
  TrashIcon,
  WarningCircleIcon,
} from '@phosphor-icons/react';
import type { WebSearchToolOutput } from '@thinkix/ai/tools';
import type { RunToolOutput } from '../tools/result-types';
import { WebSearchResults } from './WebSearchResults';
import { Trace } from './ai-elements/trace';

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
  cp: { Icon: CopyIcon, running: 'Duplicating', done: 'Duplicated an element' },
  patch: { Icon: PencilSimpleIcon, running: 'Editing', done: 'Edited an element' },
  rm: { Icon: TrashIcon, running: 'Deleting elements', done: 'Deleted elements' },
  echo: { Icon: ChatCircleIcon, running: 'Replying', done: 'Replied to a comment' },
  mv: { Icon: CheckCircleIcon, running: 'Updating a comment', done: 'Updated a comment' },
  select: { Icon: CursorIcon, running: 'Selecting', done: 'Selected elements' },
};
const WEB_SEARCH: Activity = { Icon: GlobeIcon, running: 'Searching the web', done: 'Searched the web' };
const DRAW: Activity = { Icon: PencilSimpleLineIcon, running: 'Drawing', done: 'Drew on the board' };
const UNKNOWN: Activity = { Icon: TerminalIcon, running: 'Working', done: 'Done' };

function getCommand(part: ToolPart): string {
  const command = (part.input as { command?: unknown } | undefined)?.command;
  return typeof command === 'string' ? command.trim() : '';
}

function getActivity(part: ToolPart, command: string): Activity {
  if (getToolName(part) === 'web_search') return WEB_SEARCH;
  if (getToolName(part) === 'draw') return DRAW;
  return COMMANDS[command.split(/\s/, 1)[0]] ?? UNKNOWN;
}

function getFailure(part: ToolPart, { running }: Activity): string | undefined {
  if (part.state === 'output-error') return part.errorText;
  if (part.state !== 'output-available') return undefined;
  const { exitCode, summary, error } = part.output as Partial<RunToolOutput & WebSearchToolOutput>;
  return error ?? (exitCode ? (summary ?? `${running} didn’t work`) : undefined);
}

interface AgentToolRendererProps {
  part: ToolPart;
  /** False once the reply has ended, even if it was stopped halfway through this step. */
  isActive: boolean;
  onShowDrawing: (toolCallId: string) => void;
}

export function AgentToolRenderer({ part, isActive, onShowDrawing }: AgentToolRendererProps) {
  const activity = getActivity(part, getCommand(part));
  const { Icon, running, done } = activity;
  const isUnfinished = part.state === 'input-streaming' || part.state === 'input-available';
  if (isUnfinished) {
    return <Trace Icon={Icon} isRunning={isActive} title={isActive ? running : 'Stopped'} />;
  }

  const failure = getFailure(part, activity);
  if (failure) return <Trace Icon={WarningCircleIcon} isError title={failure} />;

  const title = (part.output as Partial<RunToolOutput> | undefined)?.summary || done;
  const toolName = getToolName(part);
  const showDrawing = {
    label: 'Show on the board',
    Icon: CornersOutIcon,
    onClick: () => onShowDrawing(part.toolCallId),
  };
  return (
    <Trace action={toolName === 'draw' ? showDrawing : undefined} Icon={Icon} title={title}>
      {toolName === 'web_search' && <WebSearchResults output={part.output} />}
    </Trace>
  );
}
