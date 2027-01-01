'use client';

import { create } from 'zustand';
import { readSupport, signInFor, useAccountStore } from '@/features/account/account-store';
import type { Billing } from './pro-price';

const SEARCH_KEY = 'thinkix-return-to';
const AFTER_SIGN_IN_KEY = 'thinkix-pro-after-sign-in';
export const SEND_LATER_KEY = 'thinkix-send-when-pro';

// One id per choice, so a double click opens the same payment page.
const startCheckout = (billing: Billing) => ({ checkoutId: crypto.randomUUID() as string, billing });

export const useProStore = create(() => ({ isUpgradeOpen: false, hasJustPaid: false, isWelcomeOpen: false, ...startCheckout('monthly') }));

export const chooseBilling = (billing: Billing) => useProStore.setState(startCheckout(billing));

export const closeUpgrade = () => useProStore.setState({ isUpgradeOpen: false });

export const closeWelcome = () => useProStore.setState({ isWelcomeOpen: false });

const REASONS = {
  upgrade: 'Pro belongs to an account, so sign in first.',
  wait: 'Use the account you paid from, and Pro turns on.',
};

export function signInFirst(next: keyof typeof REASONS): void {
  sessionStorage.setItem(AFTER_SIGN_IN_KEY, next);
  signInFor(REASONS[next]);
}

export function takeAfterSignIn(): string | null {
  const next = sessionStorage.getItem(AFTER_SIGN_IN_KEY);
  sessionStorage.removeItem(AFTER_SIGN_IN_KEY);
  return next;
}

useAccountStore.subscribe(({ isSignInOpen }, before) => {
  if (before.isSignInOpen && !isSignInOpen) takeAfterSignIn();
});

export function openUpgrade(): void {
  if (useAccountStore.getState().session.status === 'guest') signInFirst('upgrade');
  else useProStore.setState({ isUpgradeOpen: true });
}

export async function openUpgradeUnlessPro(): Promise<void> {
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
