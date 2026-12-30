'use client';

import { useCallback, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { CaretDownIcon, ChalkboardIcon, EyeIcon, LockSimpleIcon, PencilSimpleIcon, PlugIcon, PlusIcon, WarningIcon, type Icon } from '@phosphor-icons/react';
import { getOrCreateName } from '@thinkix/collaboration/user-identity';
import { Button, Checkbox, Collapsible, CollapsibleContent, CollapsibleTrigger, Switch, toast } from '@thinkix/ui';
import { LogoMark } from '@thinkix/ui/components/ui/loading-logo';
import { Note, PageCard } from '@thinkix/ui/components/ui/page-card';
import { useAccountName, useSession } from '@/features/account';
import { readAgents, saveBoard, useAgentsStore, type AgentBoard } from '../agents-store';
import { describeRequest, readAppName, sendAnswer, type AgentRequest, type Answer } from '../consent';
import { nameBoards } from '../words';
import { AppIcon, findApp } from './AppIcon';

const neverChanges = () => () => {};
const readSearch = () => location.search;

const useSearch = () => useSyncExternalStore(neverChanges, readSearch, () => undefined);

const Badge = ({ children }: { children: ReactNode }) => (
  <span className="grid size-11 place-items-center rounded-xl border bg-accent [&_svg]:size-6">{children}</span>
);

const Ability = ({ Icon, children }: { Icon: Icon; children: ReactNode }) => (
  <li className="flex items-start gap-3">
    <Icon className="mt-0.5 size-4 shrink-0 text-spark" />
    <span className="min-w-0 wrap-anywhere">{children}</span>
  </li>
);

const Choice = ({ Icon, name, children }: { Icon: Icon; name: string; children: ReactNode }) => (
  <label className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-2 transition-colors duration-150 hover:bg-accent">
    <Icon className="size-4 shrink-0 text-muted-foreground" />
    <span className="min-w-0 flex-1 truncate">{name}</span>
    {children}
  </label>
);

// Someone else's link could open a board that misleads the agent.
function suggestBoards(): Set<AgentBoard> {
  const { boards } = useAgentsStore.getState();
  return new Set(boards.some(({ id }) => id) ? [] : boards.filter(({ isJoined }) => !isJoined).slice(0, 1));
}

function RequestCard({ request, email }: { request: AgentRequest; email: string }) {
  const boards = useAgentsStore((state) => state.boards);
  const personName = useAccountName();
  const [appName, setAppName] = useState<string>();
  const [canEdit, setCanEdit] = useState(request.canAskToEdit);
  const [changed, setChanged] = useState(new Set<AgentBoard>());
  const [boardsState, setBoardsState] = useState<'reading' | 'read' | 'failed'>('reading');
  const [state, setState] = useState<'asking' | 'sending' | 'done' | 'failed'>('asking');

  const showBoards = useCallback((isRead: boolean) => {
    setChanged(suggestBoards());
    setBoardsState(isRead ? 'read' : 'failed');
  }, []);
  const readBoards = () => readAgents().then(showBoards);

  useEffect(() => void readAgents().then(showBoards), [showBoards]);

  useEffect(() => {
    readAppName(request.clientId).then(setAppName, () => setState('failed'));
  }, [request.clientId]);

  const isIncluded = (board: AgentBoard) => Boolean(board.id) !== changed.has(board);
  const toggle = (board: AgentBoard) => setChanged(changed.symmetricDifference(new Set([board])));

  const answer = async (picked: Answer) => {
    setState('sending');
    try {
      const url = await sendAnswer(request, picked);
      setState('done');
      location.assign(url);
    } catch {
      setState('failed');
    }
  };

  const connect = async () => {
    setState('sending');
    try {
      for (const board of changed) await saveBoard(board, !board.id, getOrCreateName(personName));
    } catch (error) {
      toast.error('Your boards were not saved', { description: error instanceof Error ? error.message : 'Try again.' });
      await readBoards();
      setState('asking');
      return;
    }
    await answer(canEdit ? 'edit' : 'read');
  };

  if (state === 'failed') {
    return (
      <PageCard title="This request did not go through">
        <Note>It may have run out of time. Go back to your agent and connect again.</Note>
      </PageCard>
    );
  }
  if (state === 'done') {
    return (
      <PageCard title="Back to your agent">
        <Note>You can close this page once your agent says it is connected.</Note>
      </PageCard>
    );
  }
  if (boardsState === 'failed') {
    return (
      <PageCard title="Your boards could not be read">
        <Button onClick={() => void readBoards()} size="lg">
          Try again
        </Button>
      </PageCard>
    );
  }
  if (!appName || boardsState === 'reading') return <PageCard title="Connect an agent"><Note>Checking the agent…</Note></PageCard>;

  const included = boards.filter(isIncluded);
  const knownApp = findApp(request.clientId);
  return (
    <PageCard
      top={
        <div aria-hidden className="flex items-center gap-3">
          <Badge>
            <AppIcon app={knownApp} />
          </Badge>
          <PlugIcon className="size-5 text-spark" />
          <Badge>
            <LogoMark />
          </Badge>
        </div>
      }
      title={knownApp ? `Connect ${appName} to Thinkix?` : `Connect “${appName}” to Thinkix?`}
    >
      {!knownApp && (
        <p className="flex items-start gap-3 text-sm">
          <WarningIcon className="mt-0.5 size-4 shrink-0 text-warning" />
          We don’t know this agent. It chose its own name, so check that you trust it.
        </p>
      )}
      <ul className="grid gap-2.5 text-sm">
        {included.length > 0 && (
          <Ability Icon={canEdit ? PencilSimpleIcon : EyeIcon}>
            {canEdit ? 'Draw on and change' : 'Look at'} <strong className="font-semibold">{nameBoards(included)}</strong>
          </Ability>
        )}
        {canEdit && <Ability Icon={PlusIcon}>Make new boards for you</Ability>}
        <Ability Icon={LockSimpleIcon}>
          {included.length > 0 || canEdit ? 'It can’t see your other boards' : 'It can’t see any of your boards yet'}
        </Ability>
      </ul>
      <Collapsible className="text-sm">
        <CollapsibleTrigger className="group flex items-center gap-1.5 rounded-md text-muted-foreground outline-none transition-colors duration-150 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
          Change this
          <CaretDownIcon className="size-3.5 transition-transform duration-150 group-data-[state=open]:rotate-180" />
        </CollapsibleTrigger>
        <CollapsibleContent className="mt-3 grid max-h-56 overflow-y-auto rounded-lg border p-1">
          {request.canAskToEdit && (
            <Choice Icon={PencilSimpleIcon} name="Let it draw and make changes">
              <Switch checked={canEdit} onCheckedChange={setCanEdit} />
            </Choice>
          )}
          {boards.map((board) => (
            <Choice Icon={ChalkboardIcon} key={board.roomId ?? board.id} name={board.name}>
              <Checkbox checked={isIncluded(board)} onCheckedChange={() => toggle(board)} />
            </Choice>
          ))}
          <p className="px-2 py-2 text-muted-foreground">Only shared boards are listed. All your connected agents use the same ones.</p>
        </CollapsibleContent>
      </Collapsible>
      <div className="grid gap-2">
        <Button disabled={state === 'sending'} onClick={() => void connect()} size="lg">
          Connect
        </Button>
        <Button disabled={state === 'sending'} onClick={() => void answer('refuse')} size="lg" variant="ghost">
          Cancel
        </Button>
      </div>
      <p className="text-xs text-muted-foreground wrap-anywhere">
        Asked by {request.idSite ?? 'an agent'} {request.isLocal ? 'on this computer' : `and sends you to ${request.returnsTo}`}. Only
        connect if you just started this yourself. You’re signed in as {email}.
      </p>
    </PageCard>
  );
}

export function ConsentCard() {
  const search = useSearch();
  const session = useSession();
  if (search === undefined || session.status === 'loading') {
    return <PageCard title="Connect an agent"><Note>Checking the agent…</Note></PageCard>;
  }

  const request = describeRequest(search);
  if (!request) {
    return <PageCard title="Nothing to connect"><Note>Start from your agent. It opens this page when it needs your answer.</Note></PageCard>;
  }
  if (session.status !== 'signed-in') {
    return (
      <PageCard title="Sign in first">
        <Note>Then you can connect your agent.</Note>
        <Button asChild size="lg">
          <a href={`/sign-in${search}`}>Sign in</a>
        </Button>
      </PageCard>
    );
  }
  return <RequestCard email={session.email} request={request} />;
}
