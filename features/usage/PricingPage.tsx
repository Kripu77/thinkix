import { Suspense, type ReactNode } from 'react';
import { Button } from '@thinkix/ui/components/ui/button';
import { FeatureList } from '@/features/pro/FeatureList';
import { FREE_FEATURES } from '@/features/pro/included';
import { BoardLink } from './BoardLink';
import { SponsorStrip } from './SponsorStrip';

export function PricingPage({ account }: { account?: ReactNode }) {
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-10 sm:pt-8">
      <header className="flex flex-col gap-3 text-center">
        <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
          Everything is free while we build
        </h1>
        <p className="text-muted-foreground">No card, no trial clock. Tell us what is missing.</p>
      </header>

      <section className="grid items-center gap-8 rounded-xl bg-card p-6 text-card-foreground shadow-float sm:p-8 md:grid-cols-[2fr_3fr]" data-ink-frame>
        <div className="flex flex-col gap-2">
          <p className="mb-2 flex items-center gap-2.5 text-sm text-muted-foreground">
            <b className="text-4xl font-semibold tracking-tight text-foreground">$0</b>
            for everyone
          </p>
          <Suspense>
            <Button asChild size="lg">
              <BoardLink>Open a board</BoardLink>
            </Button>
          </Suspense>
          {account}
          <p className="mt-1 text-sm text-muted-foreground">
            No account needed. Sign in only if you want more messages.
          </p>
        </div>
        <FeatureList features={FREE_FEATURES} />
      </section>

      <SponsorStrip />
    </div>
  );
}
