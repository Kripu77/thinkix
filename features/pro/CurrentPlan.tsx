'use client';

import { SupporterBadge, useAccountStore, type ProPlan } from '@/features/account';
import { formatResetDate } from '@/features/usage/describe-usage';
import { SupportButton } from '@/features/usage/SupportButton';
import { GetProButton } from './GetProButton';
import { ManageBilling } from './ManageBilling';
import { useIsProOpen } from './pro-open';

function describePlan(pro: ProPlan | undefined, isProOpen: boolean): string {
  if (!pro) return isProOpen ? 'Pro has more messages, for A$8 a month.' : 'Everything is free while we build.';
  const { source, state, paidUntil, endsAt } = pro;
  if (state === 'past_due') return 'Your last payment did not go through. Check your card to keep Pro.';
  if (endsAt) return `Ends on ${formatResetDate(Date.parse(endsAt))}. You won’t be charged again.`;
  if (source === 'sponsor') return 'Comes with your GitHub sponsorship.';
  return paidUntil ? `Next payment on ${formatResetDate(Date.parse(paidUntil))}.` : 'Paid through Stripe.';
}

function PlanAction({ source, isProOpen }: { source?: ProPlan['source']; isProOpen: boolean }) {
  if (source === 'stripe') return <ManageBilling />;
  return !source && isProOpen ? <GetProButton /> : <SupportButton />;
}

export function CurrentPlan() {
  const isProOpen = useIsProOpen();
  const pro = useAccountStore((state) => state.support?.pro);

  return (
    <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border p-4" data-ink-frame>
      <div className="flex-1 basis-60">
        <h2 className="flex items-center gap-2 font-semibold">
          {pro ? 'Pro' : 'Free'}
          <SupporterBadge />
        </h2>
        <p className="text-sm text-muted-foreground">{describePlan(pro, isProOpen)}</p>
      </div>
      <PlanAction isProOpen={isProOpen} source={pro?.source} />
    </section>
  );
}
