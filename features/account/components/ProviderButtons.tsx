'use client';

import { useState } from 'react';
import { GithubLogoIcon, GoogleLogoIcon } from '@phosphor-icons/react';
import { Button, toast } from '@thinkix/ui';
import type { Provider } from '../account-store';

const PROVIDERS = [
  { id: 'github', name: 'GitHub', Icon: GithubLogoIcon },
  { id: 'google', name: 'Google', Icon: GoogleLogoIcon },
] as const;

export function ProviderButtons({ onSignIn }: { onSignIn: (provider: Provider) => Promise<void> }) {
  const [isStarting, setIsStarting] = useState(false);

  const start = async (provider: Provider) => {
    setIsStarting(true);
    try {
      await onSignIn(provider);
    } catch {
      toast.error('Sign-in did not start', { description: 'Check your connection, then try again.' });
    } finally {
      setIsStarting(false);
    }
  };

  return (
    <div className="grid gap-2">
      {PROVIDERS.map(({ id, name, Icon }) => (
        <Button disabled={isStarting} key={id} onClick={() => void start(id)} size="lg" variant="outline">
          <Icon />
          Continue with {name}
        </Button>
      ))}
    </div>
  );
}
