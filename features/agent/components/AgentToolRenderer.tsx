'use client';

import { getToolName, type DynamicToolUIPart, type ToolUIPart } from 'ai';
import {
  ArrowsLeftRightIcon,
  ChatCircleIcon,
  CircleDashedIcon,
  CopyIcon,
  CrosshairSimpleIcon,
  CursorIcon,
  EyeIcon,
  FrameCornersIcon,
  GlobeIcon,
  type Icon as PhosphorIcon,
  MagnifyingGlassIcon,
  PencilSimpleIcon,
  PlugsConnectedIcon,
  PlusIcon,
  ShapesIcon,
  TrashIcon,
  WarningIcon,
} from '@phosphor-icons/react';
import dynamic from 'next/dynamic';
import { toast } from '@thinkix/ui';
import type { WebSearchToolOutput } from '@thinkix/ai/tools';
import type { RunToolOutput } from '@thinkix/board-tools/result-types';
import { isUse, readLookup } from '../connector-parts';
import { WebSearchResults } from './WebSearchResults';
import type { ConnectorLineProps } from '@/features/connectors/components/ConnectorLine';
import { Trace } from './ai-elements/trace';

const PlainConnectorLine = () => <Trace Icon={PlugsConnectedIcon} title="Using a connected app" />;

const ConnectorLine = dynamic<ConnectorLineProps>(
  () =>
    import('@/features/connectors/components/ConnectorLine')
      .then((module) => module.ConnectorLine)
      .catch(() => {
        toast.error('Part of the chat did not load', { description: 'Check your connection, then reload the page.' });
        return PlainConnectorLine;
      }),
  { loading: PlainConnectorLine, ssr: false },
);

type ToolPart = ToolUIPart | DynamicToolUIPart;

interface Activity {
  Icon: PhosphorIcon;
  running: string;
  done: string;
}

const ACTIVITIES: Record<string, Activity> = {
  draw: { Icon: ShapesIcon, running: 'Drawing', done: 'Drew on the board' },
  web_search: { Icon: GlobeIcon, running: 'Searching the web', done: 'Searched the web' },
  ls: { Icon: EyeIcon, running: 'Looking at the board', done: 'Looked at the board' },
  cat: { Icon: EyeIcon, running: 'Reading an element', done: 'Read an element' },
  grep: { Icon: MagnifyingGlassIcon, running: 'Searching the board', done: 'Searched the board' },
  pwd: { Icon: EyeIcon, running: 'Checking the board', done: 'Checked the board' },
  cd: { Icon: ArrowsLeftRightIcon, running: 'Switching board', done: 'Switched board' },
  mkdir: { Icon: PlusIcon, running: 'Creating a board', done: 'Created a board' },
  rmdir: { Icon: TrashIcon, running: 'Deleting a board', done: 'Deleted a board' },
  touch: { Icon: PlusIcon, running: 'Adding an element', done: 'Added an element' },
  cp: { Icon: CopyIcon, running: 'Copying', done: 'Duplicated an element' },
  patch: { Icon: PencilSimpleIcon, running: 'Editing', done: 'Edited an element' },
  rm: { Icon: TrashIcon, running: 'Deleting elements', done: 'Deleted elements' },
  echo: { Icon: ChatCircleIcon, running: 'Replying', done: 'Replied to a comment' },
  mv: { Icon: ChatCircleIcon, running: 'Updating a comment', done: 'Updated a comment' },
  frame: { Icon: FrameCornersIcon, running: 'Making a frame', done: 'Made a frame' },
  select: { Icon: CursorIcon, running: 'Selecting', done: 'Selected elements' },
};
const UNKNOWN: Activity = { Icon: CircleDashedIcon, running: 'Working', done: 'Done' };

function getCommand(part: ToolPart): string {
  const command = (part.input as { command?: unknown } | undefined)?.command;
  return typeof command === 'string' ? command.trim() : '';
}

function getActivity(part: ToolPart): Activity {
  const toolName = getToolName(part);
  const name = toolName === 'run' ? getCommand(part).split(/\s/, 1)[0] : toolName;
  return ACTIVITIES[name] ?? UNKNOWN;
}

function getFailure(part: ToolPart, { running }: Activity): string | undefined {
  if (part.state === 'output-error') return part.errorText;
  if (part.state !== 'output-available') return undefined;
  const { exitCode, summary, error } = part.output as Partial<RunToolOutput & WebSearchToolOutput>;
  return error ?? (exitCode ? (summary ?? `${running} didn’t work`) : undefined);
}

interface AgentToolRendererProps extends Omit<ConnectorLineProps, 'lookup'> {
  onShowDrawing: (toolCallId: string) => void;
}

export function AgentToolRenderer({ onShowDrawing, ...line }: AgentToolRendererProps) {
  const { part, isActive } = line;
  const lookup = readLookup(part);
  if (lookup || isUse(part)) return <ConnectorLine {...line} lookup={lookup} />;

  const activity = getActivity(part);
  const { Icon, running, done } = activity;
  const isUnfinished = part.state === 'input-streaming' || part.state === 'input-available';
  if (isUnfinished) {
    return <Trace Icon={Icon} isRunning={isActive} title={isActive ? running : 'Stopped'} />;
  }

  const failure = getFailure(part, activity);
  if (failure) return <Trace Icon={WarningIcon} isError title={failure} />;

  const title = (part.output as Partial<RunToolOutput> | undefined)?.summary || done;
  const toolName = getToolName(part);
  const showDrawing = {
    label: 'Show on the board',
    Icon: CrosshairSimpleIcon,
    onClick: () => onShowDrawing(part.toolCallId),
  };
  return (
    <Trace action={toolName === 'draw' ? showDrawing : undefined} Icon={Icon} title={title}>
      {toolName === 'web_search' && <WebSearchResults output={part.output} />}
    </Trace>
  );
}
