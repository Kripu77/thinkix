import { useLocalSync, type SyncMark } from '@thinkix/storage';
import { useAccountStore } from '@/features/account/account-store';
import { useIsProOpen } from '@/features/pro/pro-open';

const NO_MARKS: SyncMark[] = [];
const NO_NAMES = new Map<string, string>();

export function useSyncing() {
  const isProOpen = useIsProOpen();
  const session = useAccountStore((state) => state.session);
  const isPro = useAccountStore((state) => state.support?.pro !== undefined);
  const local = useLocalSync();
  const account = isProOpen && session.status === 'signed-in' ? session : undefined;
  const isOn = account !== undefined && local?.accountId === account.id;
  const marks = (isProOpen && local?.marks) || NO_MARKS;
  return {
    account,
    isPro,
    isOn,
    local,
    marks,
    names: local?.names ?? NO_NAMES,
    ownMarks: marks.filter(({ accountId }) => accountId === account?.id),
  };
}
