'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { getOrCreateName } from '@thinkix/collaboration/user-identity';
import { Button, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, Switch } from '@thinkix/ui';
import { useAccountName, useAccountStore, useSession } from '@/features/account/account-store';
import {
  closeAgents,
  readAgents,
  readLastChange,
  switchBoard,
  undoChange,
  useAgentsStore,
  type AgentBoard,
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

function BoardSwitch({ board, isOpen }: { board: AgentBoard; isOpen: boolean }) {
  const personName = useAccountName();
  const [isSaving, setIsSaving] = useState(false);
  const change = async (isOn: boolean) => {
    setIsSaving(true);
    await switchBoard(board, isOn, getOrCreateName(personName));
    setIsSaving(false);
  };
  return (
    <label className="flex items-center justify-between gap-4 text-sm">
      <span className="min-w-0 truncate font-medium">{board.name}</span>
      {isOpen && <span className="mr-auto shrink-0 text-muted-foreground">This board</span>}
      <Switch checked={Boolean(board.id)} disabled={isSaving} onCheckedChange={(isOn) => void change(isOn)} />
    </label>
  );
}

function ShareThisBoard({ boardName, onShare }: Pick<AgentsDialogProps, 'boardName' | 'onShare'>) {
  const share = () => {
    useAgentsStore.setState({ turnsOnWhenShared: true });
    onShare();
  };
  return (
    <div className="grid gap-2 text-sm">
      <div className="flex items-center justify-between gap-4">
        <span className="min-w-0 truncate font-medium">{boardName}</span>
        <Button onClick={share} variant="outline">
          Share and turn on
        </Button>
      </div>
      <p className="text-muted-foreground">
        This board is only in your browser. Sharing puts it online, and anyone with the link can open and change it.
      </p>
    </div>
  );
}

function Boards({ roomId, boardName, onShare }: AgentsDialogProps) {
  const boards = useAgentsStore((state) => state.boards);
  const isThisBoard = (board: AgentBoard) => roomId !== null && board.roomId === roomId;
  const ordered = [...boards.filter(isThisBoard), ...boards.filter((board) => !isThisBoard(board))];
  return (
    <Section title="Your agents can draw on">
      {!roomId && <ShareThisBoard boardName={boardName} onShare={onShare} />}
      {ordered.map((board) => (
        <BoardSwitch board={board} isOpen={isThisBoard(board)} key={board.roomId ?? board.id} />
      ))}
      <p className="text-sm text-muted-foreground">Anyone who can edit a board can write text your agents will read.</p>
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
          {describeChange(change)} at {time}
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
      <Boards {...props} />
      {hasApps && (
        <Section title="Connected agents">
          <AppList />
        </Section>
      )}
      {props.roomId && <LastChange roomId={props.roomId} />}
      {hasApps && setup}
    </>
  );
}

export function AgentsDialog(props: AgentsDialogProps) {
  const { roomId, boardName } = props;
  const personName = useAccountName();
  const turnsOnWhenShared = useAgentsStore((state) => state.turnsOnWhenShared);
  const status = useSession().status;
  const openSignIn = useAccountStore((state) => state.openSignIn);
  const [isRead, setIsRead] = useState(false);

  useEffect(() => {
    if (roomId) void readLastChange(roomId);
    if (status === 'signed-in') void readAgents().then(() => setIsRead(true));
  }, [roomId, status]);

  useEffect(() => {
    if (!roomId || !turnsOnWhenShared) return;
    useAgentsStore.setState({ turnsOnWhenShared: false });
    void switchBoard({ roomId, name: boardName }, true, getOrCreateName(personName));
  }, [boardName, personName, roomId, turnsOnWhenShared]);

  return (
    <Dialog open onOpenChange={closeAgents}>
      <DialogContent className="max-h-[85dvh] max-w-md overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Connect an agent</DialogTitle>
          <DialogDescription>Let agents like Claude Code and Codex read and draw on your boards.</DialogDescription>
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
