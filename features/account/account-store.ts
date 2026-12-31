'use client';

import { useEffect } from 'react';
import { create } from 'zustand';
import { readAgentConfig } from '@/features/agent/agent-store';
import { readAgentRequest } from './agent-request';

export interface ProPlan {
  source: 'sponsor' | 'stripe';
  state: 'active' | 'ending' | 'past_due';
  paidUntil?: string;
  endsAt?: string;
}

interface Support {
  hasGitHub: boolean;
  isSupporter: boolean;
  pro?: ProPlan;
}

export type Session =
  | { status: 'loading' | 'off' | 'guest' }
  | { status: 'signed-in'; id: string; name: string; email: string };

interface AccountStore {
  session: Session;
  support?: Support;
  hasAskedForSession: boolean;
  isSignInOpen: boolean;
  signInReason?: string;
  openSignIn: () => void;
  closeSignIn: () => void;
}

export const useAccountStore = create<AccountStore>((set) => ({
  session: { status: 'loading' },
  hasAskedForSession: false,
  isSignInOpen: false,
  openSignIn: () => set({ isSignInOpen: true, signInReason: undefined }),
  closeSignIn: () => set({ isSignInOpen: false }),
}));

export const signInFor = (signInReason: string) => useAccountStore.setState({ isSignInOpen: true, signInReason });

function setSession(session: Session): void {
  const before = useAccountStore.getState().session.status;
  useAccountStore.setState(({ support }) => ({
    session,
    support: session.status === 'signed-in' ? support : undefined,
  }));
  if (session.status === 'signed-in') void readSupport(session);
  if (before !== 'loading' && before !== session.status) void readAgentConfig();
}

const post = (path: string, body: object = {}) =>
  fetch(`/api/auth/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

export async function readSupport(session = useAccountStore.getState().session): Promise<void> {
  const response = await fetch('/api/account', { cache: 'no-store' }).catch(() => undefined);
  if (!response?.ok) return;
  const support: Support = await response.json();
  if (useAccountStore.getState().session === session) useAccountStore.setState({ support });
}

async function readSession(): Promise<Session> {
  const response = await fetch('/api/auth/get-session', { cache: 'no-store' });
  if (response.status === 204) return { status: 'off' };
  if (!response.ok) throw new Error('The session could not be read.');
  const found: { user: { id: string; name: string; email: string } } | null = await response.json();
  if (!found) return { status: 'guest' };
  return { status: 'signed-in', id: found.user.id, name: found.user.name, email: found.user.email };
}

function askForSession(): void {
  useAccountStore.setState({ hasAskedForSession: true });
  void readSession().then(setSession, () => useAccountStore.setState({ hasAskedForSession: false }));
}

export function loadSession(): void {
  if (!useAccountStore.getState().hasAskedForSession) askForSession();
}

export function refreshSession(): void {
  if (document.visibilityState !== 'hidden') askForSession();
}

export async function confirmSession(): Promise<Session | undefined> {
  const session = await readSession().catch(() => undefined);
  if (session) setSession(session);
  return session;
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

async function goToProvider(path: string, provider: Provider, options: object = {}): Promise<void> {
  const callbackURL = location.origin + location.pathname + location.search;
  const response = await post(path, { provider, callbackURL, errorCallbackURL: callbackURL, ...options }).catch(() => {
    throw new Error('Check your connection, then try again.');
  });
  if (response.status === 429) throw new Error('Too many tries. Wait a few seconds, then try again.');
  if (!response.ok) throw new Error('Something went wrong on our side. Try again in a minute.');
  const { url }: { url: string } = await response.json();
  location.assign(url);
}

export const signIn = (provider: Provider) => goToProvider('sign-in/social', provider);
export const signInForAgent = (provider: Provider) =>
  goToProvider('sign-in/social', provider, { callbackURL: `${location.origin}/`, oauth_query: readAgentRequest(location.search) });
export const connectGitHub = () => goToProvider('link-social', 'github');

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
