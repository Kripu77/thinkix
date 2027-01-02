'use client';

import { useEffect, useEffectEvent, useState } from 'react';
import { hasChats } from '@thinkix/storage';
import { confirmSession } from '@/features/account/account-store';
import { readAgentConfig, useAgentStore } from '@/features/agent/agent-store';
import { FirstVisit, type FirstVisitProps } from './FirstVisit';

async function isNewPerson(): Promise<boolean> {
  const [session, hasSavedChats] = await Promise.all([confirmSession(), hasChats(), readAgentConfig()]);
  const isSignedOut = session?.status === 'guest' || session?.status === 'off';
  return isSignedOut && !hasSavedChats && useAgentStore.getState().isConfigured;
}

export function Greeting(props: FirstVisitProps) {
  const [isNew, setIsNew] = useState(false);
  const leave = useEffectEvent(props.onLeave);

  useEffect(() => {
    const check = { isCurrent: true };
    void isNewPerson()
      .catch(() => false)
      .then((answer) => {
        if (!check.isCurrent) return;
        if (answer) setIsNew(true);
        else leave();
      });
    return () => {
      check.isCurrent = false;
    };
  }, []);

  return isNew && <FirstVisit {...props} />;
}
