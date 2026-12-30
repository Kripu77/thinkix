'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { Button, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@thinkix/ui';
import { useAccountStore, useSession } from '@/features/account/account-store';
import {
  closeAgents,
  readAgents,
  readLastChange,
  undoChange,
  useAgentsStore,
} from '../agents-store';
import { describeChange } from '../words';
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

function Boards({ roomId, onShare }: AgentsDialogProps) {
  return (
    <Section title="What they can use">
      <p className="text-sm text-muted-foreground">
        Every board you share, now or later. Anyone who can edit a shared board can write text your agents will read.
      </p>
      {!roomId && (
        <div className="flex items-center justify-between gap-4 text-sm">
          <span>This board is only in your browser. Anyone with the link can open and change a shared board.</span>
          <Button onClick={onShare} variant="outline">
            Share it
          </Button>
        </div>
      )}
    </Section>
  );
}

function LastChange({ roomId }: { roomId: string }) {
  const change = useAgentsStore((state) => state.lastChange);
  const [isUndoing, setIsUndoing] = useState(false);
  if (!change) return null;

  const undo = async () => {
    setIsUndoing(true);
    await undoChange(roomId, change.id);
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
          Undo
        </Button>
      </div>
    </Section>
  );
}

function OwnApps(props: AgentsDialogProps) {
  const hasApps = useAgentsStore((state) => state.apps.length > 0);
  const setup = (
    <Section title={hasApps ? 'Connect another agent' : 'Connect an agent'}>
      <SetupSteps />
    </Section>
  );
  return (
    <>
      {!hasApps && setup}
      {hasApps && (
        <>
          <Section title="Connected agents">
            <AppList />
          </Section>
          <Boards {...props} />
        </>
      )}
      {props.roomId && <LastChange roomId={props.roomId} />}
      {hasApps && setup}
    </>
  );
}

export function AgentsDialog(props: AgentsDialogProps) {
  const { roomId } = props;
  const status = useSession().status;
  const openSignIn = useAccountStore((state) => state.openSignIn);
  const [isRead, setIsRead] = useState(false);

  useEffect(() => {
    if (roomId) void readLastChange(roomId);
    if (status === 'signed-in') void readAgents().then(() => setIsRead(true));
  }, [roomId, status]);

  return (
    <Dialog open onOpenChange={closeAgents}>
      <DialogContent className="max-h-[85dvh] max-w-md overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Connect an agent</DialogTitle>
          <DialogDescription>Let agents like Claude Code and Codex read and draw on the boards you share.</DialogDescription>
        </DialogHeader>
        {status === 'guest' && (
          <>
            <Button className="justify-self-start" onClick={openSignIn} size="lg">
              Sign in to connect an agent
            </Button>
            {roomId && <LastChange roomId={roomId} />}
          </>
        )}
        {isRead && <OwnApps {...props} />}
      </DialogContent>
    </Dialog>
  );
}
