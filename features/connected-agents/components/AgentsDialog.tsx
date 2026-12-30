'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { useOptionalYjsCollaboration } from '@thinkix/collaboration';
import { Button, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, Switch } from '@thinkix/ui';
import { useAccountStore, useSession } from '@/features/account/account-store';
import {
  closeAgents,
  readAgents,
  readLastChange,
  turnOffBoard,
  turnOnBoard,
  undoChange,
  useAgentsStore,
} from '../agents-store';
import { describeChange } from '../words';
import { AppList } from './ConnectedApps';
import { SetupSteps } from './SetupSteps';

interface AgentsDialogProps {
  roomId: string | null;
  boardName: string;
  onShare: () => void;
}

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="grid gap-2.5 border-t pt-4">
    <h3 className="text-sm font-semibold">{title}</h3>
    {children}
  </section>
);

function BoardSwitch({ label, isOn, onChange }: { label: string; isOn: boolean; onChange: (isOn: boolean) => Promise<void> }) {
  const [isSaving, setIsSaving] = useState(false);
  const change = async (next: boolean) => {
    setIsSaving(true);
    await onChange(next);
    setIsSaving(false);
  };
  return (
    <label className="flex items-center justify-between gap-4 text-sm font-medium">
      <span className="min-w-0 truncate">{label}</span>
      <Switch checked={isOn} disabled={isSaving} onCheckedChange={(next) => void change(next)} />
    </label>
  );
}

function ThisBoard({ roomId, boardName, onShare }: AgentsDialogProps) {
  const row = useAgentsStore((state) => state.boards.find(({ isOpen }) => isOpen));
  const personName = useOptionalYjsCollaboration()?.user.name;

  if (!roomId) {
    const share = () => {
      closeAgents();
      onShare();
    };
    return (
      <div className="grid gap-3 text-sm">
        <p>
          This board is only in your browser, where agents can’t reach it. Sharing puts it online, and anyone with the link
          can open and change it.
        </p>
        <Button className="justify-self-start" onClick={share} variant="outline">
          Share this board
        </Button>
      </div>
    );
  }
  const change = (isOn: boolean) =>
    isOn ? turnOnBoard({ roomId, name: boardName, personName: personName ?? '' }) : turnOffBoard(row!.id);
  return (
    <div className="grid gap-1.5">
      <BoardSwitch isOn={row !== undefined} label="Let my agents use this board" onChange={change} />
      <p className="text-sm text-muted-foreground">Anyone who can edit this board can write text your agent will read.</p>
    </div>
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
          {describeChange(change)} at {time}
        </span>
        <Button disabled={isUndoing} onClick={() => void undo()} variant="outline">
          Undo
        </Button>
      </div>
    </Section>
  );
}

function OwnAgents(props: AgentsDialogProps) {
  const hasApps = useAgentsStore((state) => state.apps.length > 0);
  const boards = useAgentsStore((state) => state.boards);
  const others = boards.filter(({ isOpen }) => !isOpen);
  return (
    <>
      <ThisBoard {...props} />
      <Section title="Connect an app">
        <SetupSteps />
      </Section>
      {hasApps && (
        <Section title="Connected apps">
          <AppList />
        </Section>
      )}
      {props.roomId && <LastChange roomId={props.roomId} />}
      {others.length > 0 && (
        <Section title="Other boards that are on">
          {others.map(({ id, name }) => (
            <BoardSwitch isOn key={id} label={name} onChange={() => turnOffBoard(id)} />
          ))}
        </Section>
      )}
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
    if (status === 'signed-in') void readAgents(roomId ?? undefined).then(() => setIsRead(true));
  }, [roomId, status]);

  return (
    <Dialog open onOpenChange={closeAgents}>
      <DialogContent className="max-h-[85dvh] max-w-md overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Agents</DialogTitle>
          <DialogDescription>Let apps like Claude Code and Codex read and draw on your boards.</DialogDescription>
        </DialogHeader>
        {status === 'guest' && (
          <>
            <Button className="justify-self-start" onClick={openSignIn} size="lg">
              Sign in to connect an app
            </Button>
            {roomId && <LastChange roomId={roomId} />}
          </>
        )}
        {isRead && <OwnAgents {...props} />}
      </DialogContent>
    </Dialog>
  );
}
