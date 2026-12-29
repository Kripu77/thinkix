'use client';

import { ToggleGroup, ToggleGroupItem } from '@thinkix/ui/components/ui/toggle-group';
import { chooseBilling, useProStore } from './pro-store';

const ITEM = 'h-9 w-auto gap-1.5 px-3.5 text-sm font-medium text-muted-foreground data-[state=on]:bg-card data-[state=on]:text-foreground data-[state=on]:shadow-float';

export function BillingSwitch() {
  const billing = useProStore((state) => state.billing);
  return (
    <ToggleGroup
      aria-label="How often to pay"
      className="inline-flex gap-0.5 rounded-lg bg-muted p-1"
      onValueChange={chooseBilling}
      value={billing}
    >
      <ToggleGroupItem className={ITEM} value="monthly">
        Monthly
      </ToggleGroupItem>
      <ToggleGroupItem className={ITEM} value="yearly">
        Yearly <span className="text-xs font-normal">2 months free</span>
      </ToggleGroupItem>
    </ToggleGroup>
  );
}
