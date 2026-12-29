import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { AccountMenuItems, SignInDialog, useAccountStore } from '@/features/account';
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
