'use client';

import { PRO_PRICE } from './pro-price';
import { useProStore } from './pro-store';

export function ProPrice() {
  const { price, per, inUsa, withGst } = PRO_PRICE[useProStore((state) => state.billing)];
  return (
    <div>
      <p className="flex items-center gap-2.5 text-xs text-muted-foreground">
        <b className="text-4xl font-semibold tracking-tight text-foreground tabular-nums">{price}</b>
        <span>
          {per}
          <br />
          {inUsa}
        </span>
      </p>
      <p className="mt-1.5 text-xs text-muted-foreground">Tax goes on top. In Australia you pay {withGst}.</p>
    </div>
  );
}
