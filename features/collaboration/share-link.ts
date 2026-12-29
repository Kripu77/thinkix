import { copyShareLink, getShareLink } from '@thinkix/collaboration';
import { toast } from '@thinkix/ui';

const SHARE_TOAST = 'share';

export const showShareProblem = (description: string) =>
  toast('This board isn’t shared', { id: SHARE_TOAST, description, action: undefined });

export async function shareLink(roomId: string) {
  const isCopied = await copyShareLink(roomId);
  toast(isCopied ? 'Link copied' : 'Your browser blocked copying', {
    id: SHARE_TOAST,
    description: isCopied ? 'Anyone with it can see and edit this board.' : getShareLink(roomId),
    action: { label: isCopied ? 'Copy again' : 'Copy link', onClick: () => void shareLink(roomId) },
  });
}
