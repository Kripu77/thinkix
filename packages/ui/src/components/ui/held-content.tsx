import { memo, type ReactNode } from 'react';

export const HeldContent = memo(
  ({ children }: { isHeld: boolean; children: ReactNode }) => children,
  (_, next) => next.isHeld,
);
HeldContent.displayName = 'HeldContent';
