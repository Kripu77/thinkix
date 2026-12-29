'use client';

import { Button, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@thinkix/ui';
import { useAgentStore } from '@/features/agent/agent-store';
import { BillingSwitch } from './BillingSwitch';
import { FeatureList } from './FeatureList';
import { PRO_FEATURES } from './included';
import { closeUpgrade, keepRoom, useProStore } from './pro-store';
import { ProPrice } from './ProPrice';

export function UpgradeDialog() {
  const { isUpgradeOpen, checkoutId, billing } = useProStore();
  const model = useAgentStore((state) => state.model);

  return (
    <Dialog open={isUpgradeOpen} onOpenChange={closeUpgrade}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Get Pro</DialogTitle>
          <DialogDescription className="sr-only">Choose how often to pay.</DialogDescription>
        </DialogHeader>
        <form action="/api/plan/checkout" className="grid gap-4 text-sm" method="post" onSubmit={keepRoom}>
          <div>
            <BillingSwitch />
          </div>
          <ProPrice />
          <FeatureList features={PRO_FEATURES} />
          <input name="id" type="hidden" value={checkoutId} />
          <input name="billing" type="hidden" value={billing} />
          {isUpgradeOpen && <input name="returnTo" type="hidden" value={location.pathname} />}
          <Button size="lg" type="submit">
            Continue to payment
          </Button>
        </form>
        <p className="text-xs text-muted-foreground">
          You pay on Stripe’s page. Cancel any time and keep Pro until the end of what you paid for.
          Message counts are for {model?.name ?? 'the model Thinkix uses now'}.
        </p>
      </DialogContent>
    </Dialog>
  );
}
