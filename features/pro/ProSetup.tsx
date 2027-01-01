'use client';

import { useEffect } from 'react';
import { toast } from '@thinkix/ui';
import { readAgentConfig, useAgentStore } from '@/features/agent/agent-store';
import { readSupport, useAccountStore, useSession } from '@/features/account';
import { useIsProOpen } from './pro-open';
import {
  openUpgradeUnlessPro,
  SEND_LATER_KEY,
  signInFirst,
  takeAfterSignIn,
  takeResult,
  useProStore,
} from './pro-store';
import { ProWelcome } from './ProWelcome';
import { UpgradeDialog } from './UpgradeDialog';

const CHECK_EVERY_MS = 2_000;
const MAX_CHECKS = 45;
const TOAST = { id: 'pro-setup' };

const sleep = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

async function isProConfirmed(checksLeft: number): Promise<boolean> {
  if (checksLeft === 0) return false;
  await readSupport();
  if (useAccountStore.getState().support?.pro) return true;
  await sleep(CHECK_EVERY_MS);
  return isProConfirmed(checksLeft - 1);
}

async function waitForPro(): Promise<void> {
  toast.loading('Setting up Pro', { ...TOAST, description: 'Waiting for Stripe to confirm your payment.' });
  if (await isProConfirmed(MAX_CHECKS)) {
    const isMessageWaiting = Boolean(sessionStorage.getItem(SEND_LATER_KEY));
    useProStore.setState({ hasJustPaid: true, isWelcomeOpen: !isMessageWaiting });
    if (isMessageWaiting) toast.success('Pro is on', { ...TOAST, description: undefined });
    else toast.dismiss(TOAST.id);
    await readAgentConfig();
    return;
  }
  toast('Stripe has not confirmed your payment yet', {
    ...TOAST,
    description: 'Pro turns on by itself once it does. If you paid from another account, sign in to that one.',
  });
}

function continuePurchase(isGuest: boolean): void {
  const result = takeResult();
  if (result === 'failed') toast.error('Stripe’s page did not open', { description: 'Check your plan, then try again.' });
  if (isGuest) {
    if (result === 'paid') signInFirst('wait');
    if (result === 'failed') signInFirst('upgrade');
    return;
  }
  const next = result === 'paid' ? 'wait' : takeAfterSignIn();
  if (next === 'upgrade') void openUpgradeUnlessPro();
  if (next !== 'wait') return;
  if (sessionStorage.getItem(SEND_LATER_KEY)) useAgentStore.setState({ isOpen: true });
  void waitForPro();
}

export function ProSetup() {
  const isProOpen = useIsProOpen();
  const { status } = useSession();

  useEffect(() => {
    if (isProOpen && (status === 'signed-in' || status === 'guest')) continuePurchase(status === 'guest');
  }, [isProOpen, status]);

  return (
    isProOpen && (
      <>
        <UpgradeDialog />
        <ProWelcome />
      </>
    )
  );
}
