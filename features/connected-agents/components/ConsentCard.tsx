'use client';

import { useCallback, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { WarningIcon } from '@phosphor-icons/react';
import { getOrCreateName } from '@thinkix/collaboration/user-identity';
import { Button, Checkbox, RadioGroup, RadioGroupItem, toast } from '@thinkix/ui';
import { useAccountName, useSession } from '@/features/account';
import { readAgents, saveBoard, useAgentsStore, type AgentBoard } from '../agents-store';
import { describeRequest, readAppName, sendAnswer, type AgentRequest, type Answer } from '../consent';
import { AppIcon, findApp } from './AppIcon';
import { Note, PageCard } from './PageCard';

const CHOICES = [
  { value: 'read', label: 'Read only', allows: 'See the boards you pick.' },
  { value: 'edit', label: 'Read and edit', allows: 'Also draw, change and delete things on them, and make new boards.' },
] as const;

const neverChanges = () => () => {};
const readSearch = () => location.search;

const useSearch = () => useSyncExternalStore(neverChanges, readSearch, () => undefined);

const Fact = ({ name, children }: { name: string; children: ReactNode }) => (
  <div className="flex flex-wrap justify-between gap-x-4">
    <dt className="text-muted-foreground">{name}</dt>
    <dd className="font-medium wrap-anywhere">{children}</dd>
  </div>
);

interface BoardPickerProps {
  isRead: boolean;
  changed: Set<AgentBoard>;
  canMake: boolean;
  onToggle: (board: AgentBoard) => void;
  onRead: () => void;
}

function BoardPicker({ isRead, changed, canMake, onToggle, onRead }: BoardPickerProps) {
  const boards = useAgentsStore((state) => state.boards);
  if (!isRead) {
    return (
      <div className="flex items-center justify-between gap-4">
        <Note>Reading your boards…</Note>
        <Button onClick={onRead} variant="outline">
          Try again
        </Button>
      </div>
    );
  }
  return (
    <fieldset className="grid gap-2 text-sm">
      <legend className="mb-2 font-medium">Boards it can use</legend>
      {boards.length === 0 ? (
        <p className="text-muted-foreground">
          You have no shared boards in this browser yet.{' '}
          {canMake ? 'Once it’s connected, ask it to make one.' : 'Share one, then turn it on under “Connect an AI app” in the menu.'}
        </p>
      ) : (
        <>
          <div className="grid max-h-44 overflow-y-auto rounded-lg border p-1">
            {boards.map((board) => (
              <label
                className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-2 transition-colors duration-150 hover:bg-accent"
                key={board.roomId ?? board.id}
              >
                <Checkbox checked={Boolean(board.id) !== changed.has(board)} onCheckedChange={() => onToggle(board)} />
                <span className="min-w-0 truncate">{board.name}</span>
              </label>
            ))}
          </div>
          <p className="text-muted-foreground">Your other connected apps can use these too. You can change this at any time.</p>
        </>
      )}
    </fieldset>
  );
}

function RequestCard({ request, email }: { request: AgentRequest; email: string }) {
  const [appName, setAppName] = useState<string>();
  const [choice, setChoice] = useState<Answer | undefined>(request.canAskToEdit ? undefined : 'read');
  const [changed, setChanged] = useState(new Set<AgentBoard>());
  const personName = useAccountName();
  const [state, setState] = useState<'asking' | 'sending' | 'done' | 'failed'>('asking');

  const [areBoardsRead, setAreBoardsRead] = useState(false);

  const readBoards = useCallback(async () => {
    setAreBoardsRead(false);
    setAreBoardsRead(await readAgents());
    setChanged(new Set());
  }, []);

  useEffect(() => void readAgents().then(setAreBoardsRead), []);

  useEffect(() => {
    readAppName(request.clientId).then(setAppName, () => setState('failed'));
  }, [request.clientId]);

  const toggle = (board: AgentBoard) => setChanged(changed.symmetricDifference(new Set([board])));

  const allow = async (picked: Answer) => {
    setState('sending');
    try {
      for (const board of changed) await saveBoard(board, !board.id, getOrCreateName(personName));
    } catch (error) {
      toast.error('Your boards were not saved', { description: error instanceof Error ? error.message : 'Try again.' });
      await readBoards();
      setState('asking');
      return;
    }
    await answer(picked);
  };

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

  if (state === 'failed') {
    return (
      <PageCard title="This request did not go through">
        <Note>It may have run out of time. Go back to your app and connect again.</Note>
      </PageCard>
    );
  }
  if (state === 'done') {
    return (
      <PageCard title="Back to your app">
        <Note>You can close this page once your app says it is connected.</Note>
      </PageCard>
    );
  }
  if (!appName) return <PageCard title="Connect an app"><Note>Checking the app…</Note></PageCard>;

  const choices = CHOICES.filter(({ value }) => value === 'read' || request.canAskToEdit);
  return (
    <PageCard title={`Let “${appName}” use your boards?`}>
      <p className="text-sm text-muted-foreground">
        It only reaches the boards you pick. The app chose its own name, and we haven’t checked it.
      </p>
      <dl className="grid gap-1.5 text-sm">
        <Fact name="Its ID comes from">
          <span className="flex items-center gap-1.5">
            <AppIcon app={findApp(request.clientId)} />
            {request.idSite ?? 'Thinkix'}
          </span>
        </Fact>
        <Fact name="Sends you back to">{request.isLocal ? 'This computer' : request.returnsTo}</Fact>
        <Fact name="Your account">{email}</Fact>
      </dl>
      <RadioGroup aria-label="What the app can do" onValueChange={(value) => setChoice(value as Answer)} value={choice ?? ''}>
        {choices.map(({ value, label, allows }) => (
          <label
            className="flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm transition-colors duration-150 hover:bg-accent has-data-[state=checked]:border-primary"
            key={value}
          >
            <RadioGroupItem className="mt-0.5" value={value} />
            <span>
              <span className="block font-medium">{label}</span>
              <span className="text-muted-foreground">{allows}</span>
            </span>
          </label>
        ))}
      </RadioGroup>
      <BoardPicker
        canMake={choice === 'edit'}
        changed={changed}
        isRead={areBoardsRead}
        onRead={() => void readBoards()}
        onToggle={toggle}
      />
      {request.isLocal && (
        <p className="flex items-start gap-2 text-sm">
          <WarningIcon className="mt-0.5 size-4 shrink-0 text-warning" />
          Any program on this computer could be asking. Only allow it if you just started this yourself.
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button disabled={state === 'sending'} onClick={() => void answer('refuse')} size="lg" variant="outline">
          Cancel
        </Button>
        <Button disabled={!choice || !areBoardsRead || state === 'sending'} onClick={() => choice && void allow(choice)} size="lg">
          Allow
        </Button>
      </div>
    </PageCard>
  );
}

export function ConsentCard() {
  const search = useSearch();
  const session = useSession();
  if (search === undefined || session.status === 'loading') {
    return <PageCard title="Connect an app"><Note>Checking the app…</Note></PageCard>;
  }

  const request = describeRequest(search);
  if (!request) {
    return <PageCard title="Nothing to connect"><Note>Start from your app. It opens this page when it needs your answer.</Note></PageCard>;
  }
  if (session.status !== 'signed-in') {
    return (
      <PageCard title="Sign in first">
        <Note>Then you choose what the app can do.</Note>
        <Button asChild size="lg">
          <a href={`/sign-in${search}`}>Sign in</a>
        </Button>
      </PageCard>
    );
  }
  return <RequestCard email={session.email} request={request} />;
}
