'use client';

import { useEffect } from 'react';
import { create } from 'zustand';
import { readAgentConfig } from '@/features/agent/agent-store';

export type Session =
  | { status: 'loading' | 'off' | 'guest' }
  | { status: 'signed-in'; name: string; email: string };

interface AccountStore {
  session: Session;
  hasAskedForSession: boolean;
  isSignInOpen: boolean;
  openSignIn: () => void;
  closeSignIn: () => void;
}

export const useAccountStore = create<AccountStore>((set) => ({
  session: { status: 'loading' },
  hasAskedForSession: false,
  isSignInOpen: false,
  openSignIn: () => set({ isSignInOpen: true }),
  closeSignIn: () => set({ isSignInOpen: false }),
}));

function setSession(session: Session): void {
  const before = useAccountStore.getState().session.status;
  useAccountStore.setState({ session });
  if (before !== 'loading' && before !== session.status) void readAgentConfig();
}

const post = (path: string, body: object = {}) =>
  fetch(`/api/auth/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

async function readSession(): Promise<Session> {
  const response = await fetch('/api/auth/get-session', { cache: 'no-store' });
  if (response.status === 204) return { status: 'off' };
  if (!response.ok) throw new Error('The session could not be read.');
  const found: { user: { name: string; email: string } } | null = await response.json();
  return found ? { status: 'signed-in', name: found.user.name, email: found.user.email } : { status: 'guest' };
}

function askForSession(): void {
  useAccountStore.setState({ hasAskedForSession: true });
  void readSession().then(setSession, () => useAccountStore.setState({ hasAskedForSession: false }));
}

export function loadSession(): void {
  if (!useAccountStore.getState().hasAskedForSession) askForSession();
}

function refreshSession(): void {
  if (document.visibilityState !== 'hidden') askForSession();
}

export function useSession(): Session {
  useEffect(() => {
    loadSession();
    // Every component shares this listener, so none may remove it.
    document.addEventListener('visibilitychange', refreshSession);
  }, []);
  return useAccountStore((state) => state.session);
}

export function useAccountName(): string | undefined {
  const session = useSession();
  return session.status === 'signed-in' ? session.name.trim() || undefined : undefined;
}

export type Provider = 'github' | 'google';

export async function signIn(provider: Provider): Promise<void> {
  const callbackURL = location.pathname + location.search;
  const response = await post('sign-in/social', { provider, callbackURL, errorCallbackURL: callbackURL });
  if (!response.ok) throw new Error('Sign-in did not start.');
  const { url }: { url: string } = await response.json();
  location.assign(url);
}

export async function signOut(): Promise<void> {
  const response = await post('sign-out');
  if (!response.ok) throw new Error('Sign-out failed.');
  setSession({ status: 'guest' });
}

export async function deleteAccount(): Promise<'deleted' | 'sign-in-again'> {
  const response = await post('delete-user');
  if (response.ok) {
    setSession({ status: 'guest' });
    return 'deleted';
  }
  const { code }: { code?: string } = await response.json().catch(() => ({}));
  if (response.status === 401 || code === 'SESSION_EXPIRED') return 'sign-in-again';
  throw new Error('The account was not deleted.');
}
