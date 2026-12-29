import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { SignInDialog, useAccountStore } from '@/features/account';
import { AccountMenuItems } from '@/features/account/components/AccountMenuItems';
import { useAgentStore } from '@/features/agent/agent-store';
import { DropdownMenu, DropdownMenuContent, Toaster } from '@thinkix/ui';

const answer = vi.fn();

const renderMenu = () =>
  render(
    <>
      <Toaster />
      <SignInDialog />
      <DropdownMenu open>
        <DropdownMenuContent>
          <AccountMenuItems />
        </DropdownMenuContent>
      </DropdownMenu>
    </>,
  );

beforeEach(() => {
  vi.stubGlobal('fetch', answer);
});

afterEach(() => {
  vi.unstubAllGlobals();
  history.replaceState(null, '', '/');
});

it('offers no sign-in on a server without it', async () => {
  answer.mockResolvedValue(new Response(null, { status: 204 }));
  renderMenu();
  await waitFor(() => expect(useAccountStore.getState().session.status).toBe('off'));
  expect(screen.getByText('Pricing')).toBeInTheDocument();
  expect(screen.queryByText('Sign in')).toBeNull();
});

it('explains a failed sign-in once, stays closed and keeps the room in the address', async () => {
  history.replaceState(null, '', '/?room=abc&error=email_not_verified&error_description=x');
  renderMenu();
  expect(await screen.findByText(/Verify your email address/)).toBeInTheDocument();
  expect(location.search).toBe('?room=abc');
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('notices a sign-out in another tab when this one is looked at again', async () => {
  answer.mockImplementation(async () => Response.json({ user: { name: 'Sam', email: 'sam@example.com' } }));
  renderMenu();
  renderMenu().unmount();
  document.dispatchEvent(new Event('visibilitychange'));
  await waitFor(() => expect(screen.getByText('Sign out')).toBeInTheDocument());

  useAgentStore.setState({ city: 'Sydney, AU' });
  answer.mockClear();
  answer.mockImplementation(async () => Response.json(null));
  document.dispatchEvent(new Event('visibilitychange'));
  await waitFor(() => expect(screen.getByText('Sign in')).toBeInTheDocument());
  expect(answer.mock.calls.map(([url]) => url)).toEqual(['/api/auth/get-session', '/api/agent']);
  expect(useAgentStore.getState().city).toBeUndefined();
});
