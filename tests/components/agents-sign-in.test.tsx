import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useAccountStore } from '@/features/account';
import { AgentsDialog, openAgents } from '@/features/connected-agents';
import { useAgentsStore } from '@/features/connected-agents/agents-store';

it('brings a guest back to the agents dialog after signing in, once', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ url: '#provider' })));
  useAccountStore.setState({ hasAskedForSession: true, session: { status: 'guest' } });
  const openPage = () => render(<AgentsDialog onShare={vi.fn()} roomId={null} />);

  const { unmount } = openPage();
  openAgents();
  fireEvent.click(await screen.findByRole('button', { name: 'Continue with GitHub' }));
  await waitFor(() => expect(location.hash).toBe('#provider'));
  expect(screen.getAllByRole('dialog')).toHaveLength(1);
  unmount();
  useAgentsStore.setState({ isDialogOpen: false });

  openPage().unmount();
  expect(useAgentsStore.getState().isDialogOpen).toBe(true);
  useAgentsStore.setState({ isDialogOpen: false });
  openPage();
  expect(useAgentsStore.getState().isDialogOpen).toBe(false);
});
