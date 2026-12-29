'use client';

import type { ReactNode } from 'react';
import { SupporterBadge, useAccountStore, type ProPlan } from '@/features/account';
import { formatResetDate } from '@/features/usage/describe-usage';
import { SupportButton } from '@/features/usage/SupportButton';
import { GetProButton } from './GetProButton';
import { ManageBilling } from './ManageBilling';
import { useIsProOpen } from './pro-open';

function describePro({ source, state, paidUntil, endsAt }: ProPlan): string {
  if (state === 'past_due') return 'Your last payment did not go through. Check your card to keep Pro.';
  if (endsAt) return `Ends on ${formatResetDate(Date.parse(endsAt))}. You won’t be charged again.`;
  if (source === 'sponsor') return 'Comes with your GitHub sponsorship.';
  return paidUntil ? `Next payment on ${formatResetDate(Date.parse(paidUntil))}.` : 'Paid through Stripe.';
}

export function CurrentPlan() {
  const isProOpen = useIsProOpen();
  const pro = useAccountStore((state) => state.support?.pro);

  let about = isProOpen ? 'Pro has more messages, for A$8 a month.' : 'Everything is free while we build.';
  let action: ReactNode = isProOpen ? <GetProButton /> : <SupportButton />;
  if (pro) {
    about = describePro(pro);
    action = pro.source === 'stripe' ? <ManageBilling /> : <SupportButton />;
  }

  return (
    <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border p-4">
      <div className="flex-1 basis-60">
        <h2 className="flex items-center gap-2 font-semibold">
          {pro ? 'Pro' : 'Free'}
          <SupporterBadge />
        </h2>
        <p className="text-sm text-muted-foreground">{about}</p>
      </div>
      {action}
    </section>
  );
}
