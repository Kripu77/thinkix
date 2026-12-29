import { Activity, memo, type ReactNode } from 'react';
import { HeldContent, cn } from '@thinkix/ui';

interface FadeProps {
  isShown: boolean;
  className?: string;
  children: ReactNode;
}

export const getFadeClass = (isShown: boolean) =>
  cn('duration-200', isShown ? 'transition-[opacity,translate]' : 'invisible opacity-0 transition-[opacity,translate,visibility]');

// A hidden Activity costs a commit each time it is given new props.
export const Fade = memo(function Fade({ isShown, className, children }: FadeProps) {
  return (
    <div
      className={cn('pointer-events-none absolute inset-0', getFadeClass(isShown), className)}
      inert={!isShown}
    >
      <Activity mode={isShown ? 'visible' : 'hidden'}>
        <div className="contents transition-discrete duration-200 in-inert:transition-[display]">
          <HeldContent isHeld={!isShown}>{children}</HeldContent>
        </div>
      </Activity>
    </div>
  );
});
