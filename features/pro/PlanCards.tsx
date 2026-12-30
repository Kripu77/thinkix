'use client';

import type { ReactNode } from 'react';
import { LightningIcon, PencilSimpleIcon, UsersThreeIcon, type Icon } from '@phosphor-icons/react';
import { cn } from '@thinkix/ui';
import { Button } from '@thinkix/ui/components/ui/button';
import { useAccountStore, useSession } from '@/features/account';
import { useAreAgentsOpen } from '@/features/connected-agents/agents-open';
import { BillingSwitch } from './BillingSwitch';
import { FeatureList } from './FeatureList';
import { GetProButton } from './GetProButton';
import { AGENTS_ON_FREE, AGENTS_ON_PRO, FREE_FEATURES, PRO_FEATURES, TEAM_FEATURES } from './included';
import { ProPrice } from './ProPrice';

interface PlanCardProps {
  Icon: Icon;
  name: string;
  price: ReactNode;
  purpose: string;
  action: ReactNode;
  features: string[];
  isMain?: boolean;
}

function PlanCard({ Icon, name, price, purpose, action, features, isMain }: PlanCardProps) {
  return (
    <section className={cn('flex flex-col gap-4 page-card', isMain && 'outline-2 outline-spark')}>
      <h2 className="flex items-center gap-2 font-semibold">
        <Icon className="size-5 text-spark" />
        {name}
      </h2>
      <div className="md:min-h-24">{price}</div>
      <p className="text-sm text-muted-foreground md:min-h-10">{purpose}</p>
      {action}
      <FeatureList features={features} />
    </section>
  );
}

export function PlanCards({ openBoard }: { openBoard: ReactNode }) {
  const areAgentsOpen = useAreAgentsOpen();
  const isSignedIn = useSession().status === 'signed-in';
  const isPro = useAccountStore((state) => isSignedIn && state.support?.pro !== undefined);

  return (
    <div className="flex flex-col items-center gap-6">
      <BillingSwitch />
      <div className="grid w-full gap-4 md:grid-cols-3">
        <PlanCard
          Icon={PencilSimpleIcon}
          name="Free"
          price={<b className="text-4xl font-semibold tracking-tight">$0</b>}
          purpose="For sketching, sharing and trying the assistant."
          action={openBoard}
          features={areAgentsOpen ? [...FREE_FEATURES, AGENTS_ON_FREE] : FREE_FEATURES}
        />
        <PlanCard
          isMain
          Icon={LightningIcon}
          name="Pro"
          price={<ProPrice />}
          purpose="For people who use Thinkix most days."
          action={
            isPro ? (
              <Button disabled size="lg">
                Your plan
              </Button>
            ) : (
              <GetProButton size="lg" />
            )
          }
          features={areAgentsOpen ? [...PRO_FEATURES, AGENTS_ON_PRO] : PRO_FEATURES}
        />
        <PlanCard
          Icon={UsersThreeIcon}
          name="Team"
          price={<b className="text-2xl font-semibold tracking-tight">Coming soon</b>}
          purpose="For a group that shares boards every day."
          action={
            <Button disabled size="lg" variant="outline">
              Not open yet
            </Button>
          }
          features={TEAM_FEATURES}
        />
      </div>
    </div>
  );
}
