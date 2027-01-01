'use client';

import { useState } from 'react';
import type { DynamicToolUIPart, ToolUIPart } from 'ai';
import { ArrowUUpLeftIcon, HandPalmIcon, MagnifyingGlassIcon, PlugsConnectedIcon, ShieldCheckIcon } from '@phosphor-icons/react';
import type { UseConnectorInput, UseConnectorOutput } from '@thinkix/ai';
import type { RunToolOutput } from '@thinkix/board-tools/result-types';
import { Button } from '@thinkix/ui';
import { useSession } from '@/features/account/account-store';
import { Trace } from '@/features/agent/components/ai-elements/trace';
import type { Lookup } from '@/features/agent/connector-parts';
import { findConnector, findTool, type Connector, type ConnectorTool } from '../catalog';
import { useConnection, useConnectionStore } from '../connection-store';
import { tryChange, useConnectorStore } from '../connector-store';
import { ACTION_ICONS } from './action-icons';
import { AppLogo } from './AppLogo';
import { AccessCard, ConnectCard } from './ConnectorCards';
import { SentFields } from './SentFields';

export { ShareCard, WriteCard } from './ConnectorCards';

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

function describeUse(app: Connector, tool: ConnectorTool, input: Record<string, unknown>, answer?: string): string {
  const words = tool.access === 'write' ? tool.describe(input, answer).done : tool.done;
  const done = words.replace(/\{(\w+)\}/g, (_, name) => String(input[name] ?? ''));
  const { owner, repo } = input;
  return owner && repo ? `${done} in ${owner}/${repo}` : `${done} on ${app.name}`;
}

type NeedProps = Pick<ConnectorLineProps, 'isLatest' | 'onConnect'> & {
  app: Connector;
  needs: NonNullable<UseConnectorOutput['needs']>;
};

const NEEDED = {
  connect: (name: string) => `${name} wasn’t connected`,
  'connect-again': (name: string) => `${name} needed connecting again`,
  write: (name: string) => `${name} was set to read only`,
};

function useIsStillNeeded({ app, needs }: Pick<NeedProps, 'app' | 'needs'>): boolean {
  const { status } = useSession();
  const connection = useConnection(app.id);
  const isKnown = useConnectionStore(({ connections, hasFailed }) => hasFailed || Boolean(connections));
  if (needs === 'write') return connection?.state === 'working' && connection.access === 'read';
  if (status === 'signed-in') return isKnown && connection?.state !== 'working';
  return status === 'guest';
}

function NeedLine({ app, needs, isLatest, onConnect }: NeedProps) {
  const isNeeded = useIsStillNeeded({ app, needs }) && isLatest;
  const [hasDetail, setHasDetail] = useState(false);
  const { Detail } = useConnectorStore();
  if (isNeeded && needs !== 'write') return <ConnectCard {...{ app, needs, onConnect }} />;
  return (
    <>
      {isNeeded ? (
        <AccessCard app={app} onOpen={() => setHasDetail(true)} />
      ) : (
        <Trace Icon={PlugsConnectedIcon} logo={renderLogo(app)} title={NEEDED[needs](app.name)} />
      )}
      {hasDetail && Detail && <Detail />}
    </>
  );
}

function AlwaysLine({ app, tool }: { app: Connector; tool: ConnectorTool }) {
  const session = useSession();
  const [isSaving, setIsSaving] = useState(false);
  const isOn = useConnection(app.id)?.alwaysAllowed.includes(tool.name);
  if (session.status !== 'signed-in' || isOn === undefined) return null;

  const undo = async () => {
    setIsSaving(true);
    await tryChange(session.id, app.id, { tool: tool.name, isAlwaysAllowed: false });
    setIsSaving(false);
  };
  return (
    <div className="flex items-center gap-2">
      <Trace Icon={ShieldCheckIcon} title={isOn ? 'Won’t ask for this again, on shared boards too' : 'It asks first again'} />
      {isOn && (
        <Button disabled={isSaving} onClick={() => void undo()} size="sm" variant="ghost">
          <ArrowUUpLeftIcon />
          Undo
        </Button>
      )}
    </div>
  );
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
  const tool = findTool(id, toolName);
  const Icon = tool ? ACTION_ICONS[tool.action] : PlugsConnectedIcon;
  const logo = renderLogo(app);
  const isWrite = tool?.access === 'write';
  const doing = `${isWrite ? 'Writing to' : 'Reading'} ${app?.name ?? 'a connected app'}`;
  if (isUnfinished(part)) {
    return <Trace Icon={Icon} isRunning={isActive} logo={logo} title={isActive ? doing : 'Stopped'} />;
  }

  const { needs, isError, answer, text } = (part.output ?? {}) as Partial<UseConnectorOutput>;
  if (app && needs) return <NeedLine {...{ app, needs, isLatest, onConnect }} />;
  if (answer === 'no') return <Trace Icon={HandPalmIcon} logo={logo} title="You said no, so nothing was sent" />;
  if (answer === 'not-here') {
    return <Trace Icon={HandPalmIcon} logo={logo} title="Nothing was read. Ask again whenever you like." />;
  }
  if (!app || !tool || isError || part.state === 'output-error') {
    return <Trace Icon={Icon} isError logo={logo} title={`${doing} didn’t work`} />;
  }
  return (
    <>
      <Trace Icon={Icon} logo={logo} title={describeUse(app, tool, input, text)}>
        {isWrite && <SentFields input={input} />}
      </Trace>
      {answer === 'always' && <AlwaysLine app={app} tool={tool} />}
    </>
  );
}
