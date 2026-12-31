'use client';

import { LogoMark } from '@thinkix/ui/components/ui/loading-logo';
import { Note, PageCard } from '@thinkix/ui/components/ui/page-card';
import { signInForAgent } from '../account-store';
import { SignInOptions } from './SignInOptions';

export function SignInCard() {
  return (
    <PageCard title="Sign in to Thinkix" top={<LogoMark className="size-10" />}>
      <Note>If an agent sent you here, you can connect it next.</Note>
      <SignInOptions onSignIn={signInForAgent} />
    </PageCard>
  );
}
