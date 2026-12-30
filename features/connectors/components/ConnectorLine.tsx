'use client';

import { useId, useState } from 'react';
import type { DynamicToolUIPart, ToolUIPart } from 'ai';
import { MagnifyingGlassIcon, PlugsConnectedIcon } from '@phosphor-icons/react';
import type { UseConnectorInput, UseConnectorOutput } from '@thinkix/ai';
import type { RunToolOutput } from '@thinkix/board-tools/result-types';
import { Button } from '@thinkix/ui';
import { useAccountStore, useSession } from '@/features/account/account-store';
import { Trace } from '@/features/agent/components/ai-elements/trace';
import type { Lookup } from '@/features/agent/connector-parts';
import { findConnector, type Connector, type ConnectorTool } from '../catalog';
import { useConnection, useConnectionStore } from '../connection-store';
import { startLogin } from '../connector-store';
import { ACTION_ICONS } from './action-icons';
import { AppLogo } from './AppLogo';

type ToolPart = ToolUIPart | DynamicToolUIPart;

export interface ConnectorLineProps {
  part: ToolPart;
  lookup?: Lookup;
  isActive: boolean;
  isLatest: boolean;
  onConnect: () => void;
}

const isUnfinished = ({ state }: ToolPart) => state === 'input-streaming' || state === 'input-available';

const renderLogo = (app?: Connector) => app && <AppLogo className="size-4 rounded-sm" id={app.id} />;

function describeUse(app: Connector, tool: ConnectorTool, input: Record<string, unknown>): string {
  const done = tool.done.replace(/\{(\w+)\}/g, (_, name) => String(input[name] ?? ''));
  const { owner, repo } = input;
  return owner && repo ? `${done} in ${owner}/${repo}` : `${done} on ${app.name}`;
}

function ConnectCard({ app, needs, onConnect }: { app: Connector; needs: string; onConnect: () => void }) {
  const session = useSession();
  const connection = useConnection(app.id);
  const [isLeaving, setIsLeaving] = useState(false);
  const titleId = useId();
  const isNew = needs === 'connect';

  const connect = async () => {
    onConnect();
    if (session.status !== 'signed-in') return useAccountStore.getState().openSignIn();
    setIsLeaving(true);
    await startLogin(session.id, app.id, connection?.access ?? 'read', '/');
    setIsLeaving(false);
  };

  return (
    <div
      aria-labelledby={titleId}
      className="w-full min-w-0 animate-in rounded-lg bg-card text-card-foreground shadow-float duration-200 ease-settle fade-in-0 slide-in-from-bottom-1"
      data-testid="connect-card"
      role="group"
    >
      <p className="flex items-center gap-2 px-4 pt-3 text-sm font-semibold" id={titleId}>
        <AppLogo className="size-6 rounded-md" id={app.id} />
        {isNew ? `${app.name} isn’t connected` : `Connect ${app.name} again?`}
      </p>
      <p className="px-4 pt-1 pb-3 text-sm text-muted-foreground">
        {isNew ? app.read : 'Its key has ended.'} Your question will be waiting here.
      </p>
      <div className="flex justify-end border-t p-2">
        <Button className="pointer-coarse:h-11" disabled={isLeaving} onClick={() => void connect()} size="sm">
          {isNew ? `Connect ${app.name}` : 'Connect again'}
        </Button>
      </div>
    </div>
  );
}

function useCanConnect(app: Connector): boolean {
  const { status } = useSession();
  const connection = useConnection(app.id);
  const isListed = useConnectionStore(({ connections }) => Boolean(connections));
  if (status === 'signed-in') return isListed && connection?.state !== 'working';
  return status === 'guest';
}

function NeedLine({ app, needs, isLatest, onConnect }: Omit<ConnectorLineProps, 'part' | 'lookup' | 'isActive'> & {
  app: Connector;
  needs: string;
}) {
  const canConnect = useCanConnect(app);
  if (canConnect && isLatest) return <ConnectCard {...{ app, needs, onConnect }} />;
  const title = needs === 'connect' ? `${app.name} wasn’t connected` : `${app.name} needed connecting again`;
  return <Trace Icon={PlugsConnectedIcon} logo={renderLogo(app)} title={title} />;
}

function LookupLine({ part, lookup, isActive }: Pick<ConnectorLineProps, 'part' | 'isActive'> & { lookup: Lookup }) {
  const app = findConnector(lookup.app ?? '');
  const Icon = app ? MagnifyingGlassIcon : PlugsConnectedIcon;
  const looking = app ? `Looking up ${app.name}` : 'Looking at your connected apps';
  if (isUnfinished(part)) {
    return <Trace Icon={Icon} isRunning={isActive} logo={renderLogo(app)} title={isActive ? looking : 'Stopped'} />;
  }
  const { summary, exitCode } = (part.output ?? {}) as Partial<RunToolOutput>;
  const hasFailed = part.state === 'output-error' || Boolean(exitCode);
  const title = hasFailed ? `${looking} didn’t work` : (summary ?? looking);
  return <Trace Icon={Icon} isError={hasFailed} logo={renderLogo(app)} title={title} />;
}

export function ConnectorLine({ part, lookup, isActive, isLatest, onConnect }: ConnectorLineProps) {
  if (lookup) return <LookupLine isActive={isActive} lookup={lookup} part={part} />;

  const { tool: reference = '', input = {} } = (part.input ?? {}) as Partial<UseConnectorInput>;
  const [id, toolName] = reference.split('/');
  const app = findConnector(id);
  const tool = app?.tools.find(({ name }) => name === toolName);
  const Icon = tool ? ACTION_ICONS[tool.action] : PlugsConnectedIcon;
  const logo = renderLogo(app);
  const reading = `Reading ${app?.name ?? 'a connected app'}`;
  if (isUnfinished(part)) {
    return <Trace Icon={Icon} isRunning={isActive} logo={logo} title={isActive ? reading : 'Stopped'} />;
  }

  const { needs, isError } = (part.output ?? {}) as Partial<UseConnectorOutput>;
  if (app && needs) return <NeedLine {...{ app, needs, isLatest, onConnect }} />;
  if (!app || !tool || isError || part.state === 'output-error') {
    return <Trace Icon={Icon} isError logo={logo} title={`${reading} didn’t work`} />;
  }
  return <Trace Icon={Icon} logo={logo} title={describeUse(app, tool, input)} />;
}
