import { memo, type ReactNode } from 'react';

/** Keeps showing what it last showed while `isHeld`, for something that fades out after its content is gone. */
export const HeldContent = memo(
  ({ children }: { isHeld: boolean; children: ReactNode }) => children,
  (_, next) => next.isHeld,
);
HeldContent.displayName = 'HeldContent';
