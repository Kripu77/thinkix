'use client';

import { GithubLogoIcon } from '@phosphor-icons/react';
import { Button, toast } from '@thinkix/ui';
import { connectGitHub, useAccountStore } from '../account-store';

const handleConnect = () =>
  connectGitHub().catch(() =>
    toast.error('GitHub did not open', { description: 'Check your connection, then try again.' }),
  );

export function ConnectGitHub() {
  const support = useAccountStore((state) => state.support);
  if (!support || support.hasGitHub) return null;

  return (
    <div className="flex basis-full flex-wrap items-center gap-x-3 gap-y-2">
      <Button onClick={() => void handleConnect()} variant="outline">
        <GithubLogoIcon />
        Connect GitHub
      </Button>
      <p className="text-sm text-muted-foreground">If you sponsor Thinkix, this turns on your Supporter badge.</p>
    </div>
  );
}
