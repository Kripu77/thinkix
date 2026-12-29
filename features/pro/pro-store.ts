'use client';

import { create } from 'zustand';
import { readSupport, useAccountStore } from '@/features/account/account-store';
import type { Billing } from './pro-price';

const SEARCH_KEY = 'thinkix-return-to';
const WANTS_PRO_KEY = 'thinkix-wants-pro';
export const SEND_LATER_KEY = 'thinkix-send-when-pro';

// One id per choice, so a double click opens the same payment page.
const startCheckout = (billing: Billing) => ({ checkoutId: crypto.randomUUID() as string, billing });

export const useProStore = create(() => ({ isUpgradeOpen: false, hasJustPaid: false, ...startCheckout('monthly') }));

export const chooseBilling = (billing: Billing) => useProStore.setState(startCheckout(billing));

export const closeUpgrade = () => useProStore.setState({ isUpgradeOpen: false });

export function openUpgrade(): void {
  const { session, openSignIn } = useAccountStore.getState();
  if (session.status === 'signed-in') return useProStore.setState({ isUpgradeOpen: true });
  sessionStorage.setItem(WANTS_PRO_KEY, 'yes');
  openSignIn();
}

export async function openUpgradeAfterSignIn(): Promise<void> {
  if (!sessionStorage.getItem(WANTS_PRO_KEY)) return;
  sessionStorage.removeItem(WANTS_PRO_KEY);
  await readSupport();
  if (!useAccountStore.getState().support?.pro) openUpgrade();
}

// A room link is private, so it waits here instead of going to Stripe.
export const keepRoom = () => sessionStorage.setItem(SEARCH_KEY, location.search);

export function takeResult(): string | null {
  const url = new URL(location.href);
  const result = url.searchParams.get('pro');
  if (!result) return null;
  const search = sessionStorage.getItem(SEARCH_KEY);
  sessionStorage.removeItem(SEARCH_KEY);
  if (search) {
    location.replace(`${url.pathname}${search}&pro=${result}`);
    return null;
  }
  url.searchParams.delete('pro');
  history.replaceState(history.state, '', url);
  return result;
}
