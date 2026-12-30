'use client';

import Link from 'next/link';
import { LogoMark } from '@thinkix/ui/components/ui/loading-logo';
import { Note, PageCard } from '@thinkix/ui/components/ui/page-card';
import { signInForAgent } from '../account-store';
import { ProviderButtons } from './ProviderButtons';

export function SignInCard() {
  return (
    <PageCard title="Sign in to Thinkix" top={<LogoMark className="size-10" />}>
      <Note>If an agent sent you here, you can connect it next.</Note>
      <ProviderButtons onSignIn={signInForAgent} />
      <p className="text-xs text-muted-foreground">
        No password to remember.{' '}
        <Link className="text-foreground underline" href="/privacy" prefetch={false} target="_blank">
          How we handle your data
        </Link>
      </p>
    </PageCard>
  );
}
