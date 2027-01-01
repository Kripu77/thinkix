'use client';

import { useId, useState, type ReactNode } from 'react';
import { PlugIcon } from '@phosphor-icons/react';
import { Button } from '@thinkix/ui';
import { useSession } from '@/features/account/account-store';
import type { Connector, WriteTool } from '../catalog';
import { signInToConnect, useConnection } from '../connection-store';
import { DETAIL_PRELOAD, openDetail, startLogin } from '../connector-store';
import { AppLogo } from './AppLogo';
import { SentFields } from './SentFields';

const BUTTON = { className: 'pointer-coarse:h-11', size: 'sm' } as const;

interface CardProps {
  app: Connector;
  testId: string;
  title: string;
  children: ReactNode;
  buttons: ReactNode;
}

function Card({ app, testId, title, children, buttons }: CardProps) {
  const titleId = useId();
  return (
    <div
      aria-labelledby={titleId}
      className="w-full min-w-0 animate-in rounded-lg bg-card text-card-foreground shadow-float duration-200 ease-settle fade-in-0 slide-in-from-bottom-1"
      data-testid={testId}
      role="group"
    >
      <p className="flex items-center gap-2 px-4 pt-3 text-sm font-semibold" id={titleId}>
        <AppLogo className="size-6 rounded-md" id={app.id} />
        {title}
      </p>
      <div className="px-4 pt-1 pb-3 text-sm text-muted-foreground">{children}</div>
      <div className="flex justify-end gap-2 border-t p-2">{buttons}</div>
    </div>
  );
}

export function ConnectCard({ app, needs, onConnect }: { app: Connector; needs: string; onConnect: () => void }) {
  const session = useSession();
  const connection = useConnection(app.id);
  const [isLeaving, setIsLeaving] = useState(false);
  const isNew = needs === 'connect';

  const connect = async () => {
    onConnect();
    if (session.status !== 'signed-in') return signInToConnect(app);
    setIsLeaving(true);
    await startLogin(session.id, app.id, connection?.access ?? 'read', '/');
    setIsLeaving(false);
  };

  return (
    <Card
      app={app}
      buttons={
        <Button {...BUTTON} disabled={isLeaving} onClick={() => void connect()}>
          <PlugIcon />
          {isNew ? `Connect ${app.name}` : 'Connect again'}
        </Button>
      }
      testId="connect-card"
      title={isNew ? `${app.name} isn’t connected` : `Connect ${app.name} again?`}
    >
      {isNew ? app.read : 'Its key has ended.'} Your question will be waiting here.
    </Card>
  );
}

export function AccessCard({ app, onOpen }: { app: Connector; onOpen: () => void }) {
  const open = () => {
    onOpen();
    void openDetail(app.id);
  };
  return (
    <Card
      app={app}
      buttons={
        <Button {...BUTTON} {...DETAIL_PRELOAD} onClick={open}>
          Change access
        </Button>
      }
      testId="access-card"
      title={`${app.name} is set to read only`}
    >
      The assistant can look, but it can’t change anything there. You can change that, then ask again.
    </Card>
  );
}

export function ShareCard({ app, onAnswer }: { app: Connector; onAnswer: (isAgreed: boolean) => void }) {
  return (
    <Card
      app={app}
      buttons={
        <>
          <Button {...BUTTON} data-safe-answer onClick={() => onAnswer(false)} variant="outline">
            Not now
          </Button>
          <Button {...BUTTON} onClick={() => onAnswer(true)}>
            Use {app.name}
          </Button>
        </>
      }
      testId="share-card"
      title={`Use your ${app.name} on this shared board?`}
    >
      What it reads can end up on the board, where everyone here can see it. Your answer counts for this chat.
    </Card>
  );
}

export type WriteAnswer = 'yes' | 'no' | 'always';

interface WriteCardProps {
  app: Connector;
  tool: WriteTool;
  input: Record<string, unknown>;
  onAnswer: (answer: WriteAnswer) => void;
}

export function WriteCard({ app, tool, input, onAnswer }: WriteCardProps) {
  const accountName = useConnection(app.id)?.accountName;
  const { ask, yes, no } = tool.describe(input);
  return (
    <Card
      app={app}
      buttons={
        <>
          <Button {...BUTTON} className="mr-auto pointer-coarse:h-11" onClick={() => onAnswer('always')} variant="ghost">
            Always allow
          </Button>
          <Button {...BUTTON} data-safe-answer onClick={() => onAnswer('no')} variant="outline">
            {no}
          </Button>
          <Button {...BUTTON} onClick={() => onAnswer('yes')}>
            {yes}
          </Button>
        </>
      }
      testId="write-card"
      title={ask}
    >
      <SentFields accountName={accountName} input={input} />
      <p className="mt-3 text-xs">Always allow covers {tool.covers}, on shared boards too.</p>
    </Card>
  );
}
