'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ArrowUUpLeftIcon, UsersIcon } from '@phosphor-icons/react';
import { Button, cn, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@thinkix/ui';
import { useBoardStore } from '@thinkix/storage';
import { useSession } from '@/features/account/account-store';
import { SignInOptions } from '@/features/account/components/SignInOptions';
import { syncBoards } from '@/features/sync/sync-boards';
import { useSyncing } from '@/features/sync/use-syncing';
import {
  closeAgents,
  readAgents,
  readLastChange,
  signInForAgents,
  undoChange,
  useAgentsStore,
  type AskedPlace,
} from '../agents-store';
import { describeChange } from '../words';
import { APP_IDS, AppIcon } from './AppIcon';
import { AppList } from './ConnectedApps';
import { SetupSteps } from './SetupSteps';

interface AgentsDialogProps {
  roomId: string | null;
  onShare: () => void;
}

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="grid gap-2.5 border-t pt-4">
    <h3 className="text-sm font-semibold">{title}</h3>
    {children}
  </section>
);

const AppTiles = () => (
  <div aria-hidden className="flex gap-2">
    {APP_IDS.map((app) => (
      <span className="grid size-9 place-items-center rounded-lg border bg-muted [&_svg]:size-5" key={app}>
        <AppIcon app={app} />
      </span>
    ))}
  </div>
);

function usePlace(roomId: string | null): AskedPlace | undefined {
  const { isOn, isPro, ownMarks } = useSyncing();
  const boardId = useBoardStore((state) => state.currentBoard?.id);
  const isSynced = isOn && isPro && ownMarks.some((mark) => mark.boardId === boardId);
  return useMemo(() => {
    if (roomId) return { roomId };
    return isSynced && boardId ? { boardId } : undefined;
  }, [boardId, isSynced, roomId]);
}

type SectionsProps = Pick<AgentsDialogProps, 'onShare'> & { place?: AskedPlace };

function Boards({ place, onShare }: SectionsProps) {
  const { account, isPro } = useSyncing();
  return (
    <Section title="What they can use">
      <p className="text-sm text-muted-foreground">
        Every board you share{account && isPro && ', and every private board you sync'}, now or later. Anyone who can edit a
        shared board can write text your agents will read.
      </p>
      {place && 'boardId' in place && (
        <p className="text-sm text-muted-foreground">
          This board is private. Its comments stay in your browser, so agents can’t see them.
        </p>
      )}
      {!place && (
        <div className="flex items-center justify-between gap-4 text-sm">
          <span>This board is only in your browser. Anyone with the link can open and change a shared board.</span>
          <Button onClick={onShare} variant="outline">
            <UsersIcon />
            Share it
          </Button>
        </div>
      )}
    </Section>
  );
}

function LastChange({ place }: { place: AskedPlace }) {
  const change = useAgentsStore((state) => state.lastChange);
  const [isUndoing, setIsUndoing] = useState(false);
  if (!change) return null;

  const undo = async () => {
    setIsUndoing(true);
    const isPrivate = 'boardId' in place;
    // Undo skips what someone changed since, but only if it was sent.
    if (isPrivate) await syncBoards({ isFull: false });
    await undoChange(place, change.id);
    if (isPrivate) await syncBoards({ isFull: true });
    setIsUndoing(false);
  };
  const time = new Intl.DateTimeFormat('en', { hour: 'numeric', minute: '2-digit' }).format(change.at);
  return (
    <Section title="Last change by an agent">
      <div className="flex items-center justify-between gap-4 text-sm">
        <span className="min-w-0 wrap-anywhere">
          {describeChange(change)} by {change.appName} at {time}
        </span>
        <Button disabled={isUndoing} onClick={() => void undo()} variant="outline">
          <ArrowUUpLeftIcon />
          Undo
        </Button>
      </div>
    </Section>
  );
}

function OwnApps(props: SectionsProps) {
  const hasApps = useAgentsStore((state) => state.apps.length > 0);
  return (
    <>
      {!hasApps && <SetupSteps />}
      {hasApps && (
        <>
          <Section title="Connected agents">
            <AppList />
          </Section>
          <Boards {...props} />
        </>
      )}
      {props.place && <LastChange place={props.place} />}
      {hasApps && (
        <Section title="Connect another agent">
          <SetupSteps />
        </Section>
      )}
    </>
  );
}

export function AgentsDialog({ roomId, onShare }: AgentsDialogProps) {
  const place = usePlace(roomId);
  const status = useSession().status;
  const isGuest = status === 'guest';
  const [isRead, setIsRead] = useState(false);

  useEffect(() => {
    if (place) void readLastChange(place);
  }, [place]);

  useEffect(() => {
    if (status === 'signed-in') void readAgents().then(() => setIsRead(true));
  }, [status]);

  return (
    <Dialog open onOpenChange={closeAgents}>
      <DialogContent className={cn('max-h-[85dvh] max-w-md overflow-y-auto', isGuest && 'max-w-sm gap-5')}>
        {isGuest && <AppTiles />}
        <DialogHeader>
          <DialogTitle>Connect an agent</DialogTitle>
          <DialogDescription>
            {isGuest ? 'Sign in to let' : 'Let'} agents like Claude Code and Codex read and draw on your boards.
          </DialogDescription>
        </DialogHeader>
        {isGuest && (
          <>
            <SignInOptions onSignIn={signInForAgents} />
            {roomId && <LastChange place={{ roomId }} />}
          </>
        )}
        {isRead && <OwnApps onShare={onShare} place={place} />}
      </DialogContent>
    </Dialog>
  );
}
