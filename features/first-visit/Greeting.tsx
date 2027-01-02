'use client';

import { useEffect, useEffectEvent, useState } from 'react';
import { isNewBrowser } from '@thinkix/storage';
import { confirmSession, useSession } from '@/features/account/account-store';
import { readAgentConfig } from '@/features/agent/agent-store';
import { FirstVisit, type FirstVisitProps } from './FirstVisit';

const LONGEST_WAIT_MS = 5000;

async function isNewPerson(): Promise<boolean> {
  const [session, isNew, isConfigured] = await Promise.all([confirmSession(), isNewBrowser(), readAgentConfig()]);
  const isSignedOut = session?.status === 'guest' || session?.status === 'off';
  return isSignedOut && isNew && isConfigured;
}

const giveUp = () => new Promise<boolean>((resolve) => setTimeout(resolve, LONGEST_WAIT_MS, false));

export function Greeting(props: FirstVisitProps) {
  const [isNew, setIsNew] = useState(false);
  const isSignedIn = useSession().status === 'signed-in';
  const greet = useEffectEvent((isNewcomer: boolean) => (isNewcomer ? setIsNew(true) : props.onLeave()));

  useEffect(() => {
    void Promise.race([isNewPerson(), giveUp()])
      .catch(() => false)
      .then((isNewcomer) => greet(isNewcomer));
  }, []);

  useEffect(() => {
    if (isSignedIn) greet(false);
  }, [isSignedIn]);

  return isNew && <FirstVisit {...props} />;
}
