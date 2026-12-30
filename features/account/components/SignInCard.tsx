'use client';

import Link from 'next/link';
import { LogoMark } from '@thinkix/ui/components/ui/loading-logo';
import { signInForAgent } from '../account-store';
import { ProviderButtons } from './ProviderButtons';

export function SignInCard() {
  return (
    <section className="mx-auto mt-6 grid max-w-sm gap-4 night-card rounded-xl p-6 text-card-foreground sm:mt-16">
      <LogoMark className="size-10" />
      <div className="grid gap-1">
        <h1 className="text-xl font-semibold tracking-tight">Sign in to Thinkix</h1>
        <p className="text-sm text-muted-foreground">
          If an agent sent you here, you can connect it next.
        </p>
      </div>
      <ProviderButtons onSignIn={signInForAgent} />
      <p className="text-xs text-muted-foreground">
        No password to remember.{' '}
        <Link className="text-foreground underline" href="/privacy" prefetch={false} target="_blank">
          How we handle your data
        </Link>
      </p>
    </section>
  );
}
