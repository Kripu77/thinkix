'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useState } from 'react';
import { Button, toast } from '@thinkix/ui';
import type { Provider } from '../account-store';
import github from '../logos/github.svg';
import google from '../logos/google.svg';

const PROVIDERS = [
  { id: 'github', name: 'GitHub', logo: github, tone: 'dark:invert' },
  { id: 'google', name: 'Google', logo: google, tone: '' },
] as const;

export function SignInOptions({ onSignIn }: { onSignIn: (provider: Provider) => Promise<void> }) {
  const [isStarting, setIsStarting] = useState(false);

  const start = async (provider: Provider) => {
    setIsStarting(true);
    try {
      await onSignIn(provider);
    } catch (error) {
      toast.error('Sign-in did not start', { description: (error as Error).message });
    } finally {
      setIsStarting(false);
    }
  };

  return (
    <div className="grid gap-2">
      {PROVIDERS.map(({ id, name, logo, tone }) => (
        <Button disabled={isStarting} key={id} onClick={() => void start(id)} size="lg" variant="outline">
          <Image alt="" className={tone} height={18} src={logo} width={18} />
          Continue with {name}
        </Button>
      ))}
      <Link
        className="mt-2 inline-flex items-center justify-self-center text-xs text-muted-foreground underline underline-offset-2 transition-colors duration-150 hover:text-foreground pointer-coarse:mt-0 pointer-coarse:-mb-3 pointer-coarse:min-h-11"
        href="/privacy"
        prefetch={false}
        target="_blank"
      >
        How we handle your data
      </Link>
    </div>
  );
}
