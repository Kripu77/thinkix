'use client';

import { useEffect } from 'react';
import { ArrowUUpLeftIcon, EyeIcon } from '@phosphor-icons/react';
import { useAgentEvents, useYjsCollaboration } from '@thinkix/collaboration';
import { getOrCreateName } from '@thinkix/collaboration/user-identity';
import { toast } from '@thinkix/ui';
import { useAccountName, useSession } from '@/features/account/account-store';
import { focusAndRevealElements } from '@/features/board/utils';
import { useBoardState } from '@/features/board/hooks/use-board-state';
import { CHANGE_TOAST, shareWithAgents, undoChange, useAgentsStore } from '../agents-store';
import { playIn } from '../play-in';
import { describeChange } from '../words';
import { AgentAvatar } from './AppIcon';

export function AgentNotices({ roomId }: { roomId: string }) {
  const isSignedIn = useSession().status === 'signed-in';
  const personName = useAccountName();
  const { board } = useBoardState();
  const { doc } = useYjsCollaboration();

  useAgentEvents((event) => {
    if (!board || !doc) return;
    if (event.type === 'agent-drawing') return playIn(board, doc, event.added);
    const { touched, appAddress, changeId: id, ...counts } = event;
    const lastChange = { ...counts, id, at: Date.now() };
    useAgentsStore.setState({ lastChange });
    toast(lastChange.appName, {
      id: CHANGE_TOAST,
      icon: <AgentAvatar address={appAddress} />,
      description: describeChange(lastChange),
      duration: 10_000,
      cancel: { label: <><ArrowUUpLeftIcon /> Undo</>, onClick: () => void undoChange({ roomId }, id) },
      action: touched.length > 0 && {
        label: <><EyeIcon /> Show me</>,
        onClick: (click) => {
          click.preventDefault();
          focusAndRevealElements(board, board.children.filter((element) => touched.includes(element.id)));
        },
      },
    });
  });

  useEffect(() => {
    if (isSignedIn) shareWithAgents(getOrCreateName(personName)).catch(console.error);
  }, [isSignedIn, personName, roomId]);

  useEffect(() => () => void toast.dismiss(CHANGE_TOAST), [roomId]);

  return null;
}
