'use client';

import { useEffect, useState, type ComponentType, type ReactNode } from 'react';
import {
  ArrowSquareOutIcon,
  CaretRightIcon,
  ClockCountdownIcon,
  EyeIcon,
  FileTextIcon,
  FolderSimpleIcon,
  ChatTextIcon,
  ListBulletsIcon,
  MagnifyingGlassIcon,
  PencilSimpleIcon,
  UserCircleIcon,
} from '@phosphor-icons/react';
import { Button, cn, Collapsible, CollapsibleContent, CollapsibleTrigger } from '@thinkix/ui';
import { useSession } from '@/features/account/account-store';
import { UNUSED_DAYS, type Action, type Connector } from '../catalog';
import { readRepositories, type Connection, type Repositories } from '../connector-api';
import { closeDetail, describeState, endConnection, readDaysLeft, startLogin } from '../connector-store';
import { AppLogo } from './AppLogo';

const ACTION_ICONS: Record<Action, ComponentType<{ className?: string }>> = {
  search: MagnifyingGlassIcon,
  list: ListBulletsIcon,
  open: FileTextIcon,
  person: UserCircleIcon,
  edit: PencilSimpleIcon,
  comment: ChatTextIcon,
};

type Part = ComponentType<{ className?: string; children?: ReactNode }>;

interface DetailProps {
  connector: Connector;
  connection?: Connection;
  Title: Part;
  Description: Part;
}

const LINE = 'flex min-h-11 w-full items-center gap-2.5 px-3 py-2 text-left';

const formatDay = (date: string) => new Date(date).toLocaleDateString('en-AU', { day: 'numeric', month: 'long' });

function Group({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="grid gap-1.5">
      <h3 className="text-xs font-medium text-muted-foreground">{title}</h3>
      <div className="divide-y rounded-lg border bg-muted/50">{children}</div>
      {note && <p className="text-xs text-muted-foreground">{note}</p>}
    </section>
  );
}

function useRepositories(accountId: string | undefined, connection: Connection | undefined) {
  const [repositories, setRepositories] = useState<Repositories>();
  const id = connection?.state === 'working' ? connection.connector : undefined;

  useEffect(() => {
    if (!accountId || !id) return;
    const controller = new AbortController();
    const read = async () => {
      if (document.visibilityState === 'hidden') return;
      const found = await readRepositories(accountId, id).catch(() => undefined);
      if (!controller.signal.aborted) setRepositories(found);
    };
    void read();
    document.addEventListener('visibilitychange', read, { signal: controller.signal });
    return () => controller.abort();
  }, [accountId, id]);

  return repositories;
}

function Disconnect({ connector, accountId, onKeep, Title, Description }: Omit<DetailProps, 'connection'> & {
  accountId: string;
  onKeep: () => void;
}) {
  const [isEnding, setIsEnding] = useState(false);
  const confirm = async () => {
    setIsEnding(true);
    await endConnection(accountId, connector.id);
    setIsEnding(false);
  };

  return (
    <>
      <div className="grid gap-1.5 p-5 pr-12">
        <Title>Disconnect {connector.name}?</Title>
        <Description>
          The assistant can’t reach it any more. Our copy of the key is deleted straight away.{' '}
          {connector.afterDisconnect} Boards keep what was drawn.
        </Description>
      </div>
      <div className="flex justify-end gap-2 border-t px-5 py-3">
        <Button autoFocus onClick={onKeep} variant="outline">
          Keep
        </Button>
        <Button disabled={isEnding} onClick={() => void confirm()} variant="destructive">
          Disconnect
        </Button>
      </div>
    </>
  );
}

export function ConnectorDetail({ connector, connection, Title, Description }: DetailProps) {
  const session = useSession();
  const accountId = session.status === 'signed-in' ? session.id : undefined;
  const [isAsking, setIsAsking] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);
  const repositories = useRepositories(accountId, connection);
  const { id, name, about, read, heldBy, tools } = connector;
  const isWorking = connection?.state === 'working';
  const needsRepositories = repositories?.count === 0;

  if (!accountId) return null;
  if (isAsking) {
    return <Disconnect {...{ accountId, connector, Title, Description }} onKeep={() => setIsAsking(false)} />;
  }

  const leave = async () => {
    setIsLeaving(true);
    await startLogin(accountId, id, connection?.access ?? 'read');
    setIsLeaving(false);
  };

  return (
    <>
      <div className="flex items-center gap-3 p-5 pr-12 pb-4">
        <AppLogo id={id} />
        <div className="min-w-0">
          <Title>{name}</Title>
          <Description className="truncate">{connection ? describeState(connection, name) : about}</Description>
        </div>
      </div>
      <div className="grid min-h-0 flex-1 gap-5 overflow-y-auto overscroll-contain px-5 pb-5 text-sm">
        <Group note={heldBy} title="Access">
          <div className={cn(LINE, 'items-start')}>
            <EyeIcon className="mt-0.5 size-4 shrink-0" />
            <p>
              <span className="font-medium">Read only</span>
              <span className="block text-muted-foreground">{read}</span>
            </p>
          </div>
        </Group>
        <Group title="Connection">
          {isWorking && (
            <div className={LINE}>
              <FolderSimpleIcon className="size-4 shrink-0 text-muted-foreground" />
              <span className="flex-1">Repositories</span>
              <span className="text-muted-foreground" role="status">
                {needsRepositories ? 'None chosen' : repositories && `${repositories.count} chosen`}
              </span>
              {repositories && !needsRepositories && (
                <Button asChild className="-my-1 -mr-1.5" size="icon-sm" variant="ghost">
                  <a aria-label={`Change on ${name}`} href={repositories.changeUrl} rel="noreferrer" target="_blank">
                    <ArrowSquareOutIcon />
                  </a>
                </Button>
              )}
            </div>
          )}
          <Collapsible>
            <CollapsibleTrigger
              className={cn(LINE, 'group rounded-lg outline-none transition-colors duration-150 hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring')}
            >
              <EyeIcon className="size-4 shrink-0 text-muted-foreground" />
              <span className="flex-1">Can read</span>
              <span className="text-muted-foreground">{tools.length} actions</span>
              <CaretRightIcon className="size-3.5 text-muted-foreground transition-transform duration-150 group-data-[state=open]:rotate-90" />
            </CollapsibleTrigger>
            <CollapsibleContent>
              <ul className="gap-4 pr-3 pb-3 pl-9.5 text-muted-foreground sm:columns-2">
                {tools.map(({ name: tool, title, action }) => {
                  const Icon = ACTION_ICONS[action];
                  return (
                    <li className="flex items-center gap-2 py-0.5" key={tool}>
                      <Icon className="size-3.5 shrink-0" />
                      {title}
                    </li>
                  );
                })}
              </ul>
            </CollapsibleContent>
          </Collapsible>
          <div className={LINE}>
            <ClockCountdownIcon className="size-4 shrink-0 text-muted-foreground" />
            <span className="flex-1">Ends</span>
            <span className={isWorking && readDaysLeft(connection) ? 'text-warning' : 'text-muted-foreground'}>
              {isWorking ? `${formatDay(connection.endsAt)} if not used` : `After ${UNUSED_DAYS} days without use`}
            </span>
          </div>
        </Group>
      </div>
      <div className="flex items-center gap-2 border-t px-5 py-3">
        {isWorking && (
          <Button className="-ml-3 text-destructive" onClick={() => setIsAsking(true)} variant="ghost">
            Disconnect
          </Button>
        )}
        <span className="flex-1" />
        {!isWorking && (
          <Button disabled={isLeaving} onClick={() => void leave()}>
            {connection ? 'Connect again' : `Continue to ${name}`}
          </Button>
        )}
        {isWorking && needsRepositories && (
          <Button asChild>
            <a href={repositories.changeUrl} rel="noreferrer" target="_blank">
              Choose repositories
            </a>
          </Button>
        )}
        {isWorking && !needsRepositories && (
          <Button onClick={closeDetail} variant="outline">
            Done
          </Button>
        )}
      </div>
    </>
  );
}
