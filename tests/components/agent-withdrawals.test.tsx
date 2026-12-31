import { act, render, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { forgetDeletedRooms, useBoardStore } from '@thinkix/storage';
import { useAccountStore } from '@/features/account/account-store';
import { AgentsDialog } from '@/features/connected-agents';
import { AgentsOpenProvider } from '@/features/connected-agents/agents-open';

vi.mock('@thinkix/storage', async (load) => ({
  ...(await load<typeof import('@thinkix/storage')>()),
  sortOwnRooms: async () => ({ boards: [], oldRoomIds: ['room-plan'] }),
  forgetDeletedRooms: vi.fn(),
}));

it('takes a deleted board away from agents, and tries again after a failure', async () => {
  const fetchMock = vi.fn<typeof fetch>(async () => Response.json({ removedIds: ['room-plan'] }));
  vi.stubGlobal('fetch', fetchMock);
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const board = { name: 'Plan', elementCount: 0, createdAt: 0, updatedAt: 0 };
  useBoardStore.setState({ boards: [{ ...board, id: 'plan' }, { ...board, id: 'other' }] });
  useAccountStore.setState({ hasAskedForSession: true, session: { status: 'signed-in', id: 'me', name: 'Sam', email: 'sam@example.com' } });

  fetchMock.mockRejectedValueOnce(new Error('offline'));
  render(
    <AgentsOpenProvider mcpAddress="http://localhost:3000/api/mcp">
      <AgentsDialog onShare={vi.fn()} roomId={null} />
    </AgentsOpenProvider>,
  );
  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
  expect(forgetDeletedRooms).not.toHaveBeenCalled();

  act(() => useBoardStore.setState(({ boards }) => ({ boards: boards.slice(1) })));
  await waitFor(() => expect(forgetDeletedRooms).toHaveBeenCalledWith(['room-plan']));
  expect(fetchMock.mock.lastCall).toMatchObject(['/api/agents/boards', { method: 'DELETE', body: '{"roomIds":["room-plan"]}' }]);
});
