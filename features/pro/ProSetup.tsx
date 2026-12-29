'use client';

import { useEffect } from 'react';
import { toast } from '@thinkix/ui';
import { readAgentConfig, useAgentStore } from '@/features/agent/agent-store';
import { readSupport, useAccountStore, useSession } from '@/features/account';
import { openUpgrade, openUpgradeAfterSignIn, SEND_LATER_KEY, takeResult, useProStore } from './pro-store';
import { UpgradeDialog } from './UpgradeDialog';

const CHECK_EVERY_MS = 2_000;
const MAX_CHECKS = 45;
const TOAST = { id: 'pro-setup' };

const sleep = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

async function waitForPro(): Promise<void> {
  toast.loading('Setting up Pro', { ...TOAST, description: 'Waiting for Stripe to confirm your payment.' });
  for (let check = 0; check < MAX_CHECKS; check++) {
    await readSupport();
    if (useAccountStore.getState().support?.pro) {
      useProStore.setState({ hasJustPaid: true });
      await readAgentConfig();
      toast.success('Pro is on', { ...TOAST, description: undefined });
      return;
    }
    await sleep(CHECK_EVERY_MS);
  }
  toast('Stripe has not confirmed your payment yet', {
    ...TOAST,
    description: 'Pro turns on by itself once it does. You will not be charged twice.',
  });
}

export function ProSetup() {
  const { status } = useSession();

  useEffect(() => {
    if (status !== 'signed-in' && status !== 'guest') return;
    const result = takeResult();
    if (status === 'guest') {
      if (result) openUpgrade();
      return;
    }
    void openUpgradeAfterSignIn();
    if (result === 'failed') {
      toast.error('The payment page did not open', { description: 'Check your plan, then try again.' });
    }
    if (result !== 'paid') return;
    if (sessionStorage.getItem(SEND_LATER_KEY)) useAgentStore.setState({ isOpen: true });
    void waitForPro();
  }, [status]);

  return <UpgradeDialog />;
}
