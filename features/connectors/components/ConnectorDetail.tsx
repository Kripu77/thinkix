'use client';

import Link from 'next/link';
import { useEffect, useState, type ComponentType, type ReactNode } from 'react';
import {
  ArrowSquareOutIcon,
  CaretRightIcon,
  CheckCircleIcon,
  ClockCountdownIcon,
  EyeIcon,
  FolderSimpleIcon,
} from '@phosphor-icons/react';
import { Button, cn, Collapsible, CollapsibleContent, CollapsibleTrigger } from '@thinkix/ui';
import { useSession } from '@/features/account/account-store';
import { useAgentStore } from '@/features/agent/agent-store';
import { UNUSED_DAYS, type Connector } from '../catalog';
import { readRepositories, type Connection, type Repositories } from '../connector-api';
import { closeDetail, describeState, endConnection, readDaysLeft, startLogin } from '../connector-store';
import { ACTION_ICONS } from './action-icons';
import { AppLogo } from './AppLogo';

type Part = ComponentType<{ className?: string; children?: ReactNode }>;

interface DetailProps {
  connector: Connector;
  connection?: Connection;
  Title: Part;
  Description: Part;
}

const ROW = 'flex min-h-15 w-full items-center gap-3 px-5 py-2.5 text-left';

const formatDay = (date: string) => new Date(date).toLocaleDateString('en-AU', { day: 'numeric', month: 'long' });

function describeChosen(repositories: Repositories | undefined): string {
  if (!repositories) return 'Checking which you chose';
  const { count, first } = repositories;
  if (count === 0) return 'None chosen yet';
  return count > 1 ? `${first} and ${count - 1} more` : (first ?? '1 chosen');
}

function RowText({ title, children }: { title: string; children: ReactNode }) {
  return (
    <span className="min-w-0 flex-1">
      <span className="block font-medium">{title}</span>
      <span className="block text-muted-foreground wrap-anywhere">{children}</span>
    </span>
  );
}

const focus = (link: HTMLElement | null) => link?.focus();

function openAssistant(): void {
  closeDetail();
  useAgentStore.setState({ isOpen: true });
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
      <div className="flex items-center gap-3 p-5 pr-12">
        <AppLogo id={id} />
        <div className="min-w-0">
          <Title>{name}</Title>
          <Description className="flex items-center gap-1.5">
            {isWorking && <CheckCircleIcon className="size-4 shrink-0 text-success" weight="fill" />}
            <span className="min-w-0 truncate">{connection ? describeState(connection, name) : about}</span>
          </Description>
        </div>
      </div>
      <div className="min-h-0 flex-1 divide-y overflow-y-auto overscroll-contain border-t text-sm">
        {isWorking && (
          <div className={ROW}>
            <FolderSimpleIcon className="size-5 shrink-0 text-muted-foreground" />
            <RowText title="Repositories">
              <span role="status">{describeChosen(repositories)}</span>
            </RowText>
            {repositories && !needsRepositories && (
              <Button asChild size="sm" variant="outline">
                <a href={repositories.changeUrl} rel="noreferrer" target="_blank">
                  Change
                  <ArrowSquareOutIcon />
                </a>
              </Button>
            )}
          </div>
        )}
        <Collapsible>
          <CollapsibleTrigger
            className={cn(ROW, 'group outline-none transition-colors duration-150 hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset')}
          >
            <EyeIcon className="size-5 shrink-0 text-muted-foreground" />
            <RowText title="Read only">{read}</RowText>
            <CaretRightIcon className="size-4 shrink-0 text-muted-foreground transition-transform duration-150 group-data-[state=open]:rotate-90" />
          </CollapsibleTrigger>
          <CollapsibleContent>
            <ul className="gap-4 pr-5 pb-4 pl-13 text-muted-foreground sm:columns-2">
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
        <div className={ROW}>
          <ClockCountdownIcon className="size-5 shrink-0 text-muted-foreground" />
          <RowText title="Ends by itself">
            <span className={cn(isWorking && readDaysLeft(connection) && 'text-warning')}>
              {isWorking ? `On ${formatDay(connection.endsAt)}, unless you use it` : `After ${UNUSED_DAYS} days without use`}
            </span>
          </RowText>
        </div>
        {!isWorking && <p className="px-5 py-3 text-xs text-muted-foreground">{heldBy}</p>}
      </div>
      <div className="flex items-center gap-2 border-t px-5 py-3">
        {isWorking && (
          <Button className="-ml-3 text-destructive" onClick={() => setIsAsking(true)} variant="ghost">
            Disconnect
          </Button>
        )}
        <span className="flex-1" />
        {!isWorking && (
          <Button autoFocus disabled={isLeaving} onClick={() => void leave()}>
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
          <Button asChild>
            <Link href={`/${location.search}`} onClick={openAssistant} ref={focus}>
              Ask the assistant
            </Link>
          </Button>
        )}
      </div>
    </>
  );
}
