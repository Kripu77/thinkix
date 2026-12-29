import { Activity, type ReactNode } from 'react';
import { HeldContent, cn } from '@thinkix/ui';

interface FadeProps {
  isShown: boolean;
  className?: string;
  children: ReactNode;
}

// Stays on the page, so a change of mind halfway turns the fade round from where it is.
export function Fade({ isShown, className, children }: FadeProps) {
  return (
    <div
      className={cn(
        'pointer-events-none absolute inset-0 duration-200',
        // Only hiding waits for the fade. What is shown takes clicks and the keyboard at once.
        isShown ? 'transition-[opacity,translate]' : 'invisible opacity-0 transition-[opacity,translate,visibility]',
        className,
      )}
      inert={!isShown}
    >
      {/* Stops what is inside at once. It stays in sight until it has faded. */}
      <Activity mode={isShown ? 'visible' : 'hidden'}>
        <div className="contents transition-discrete duration-200 in-inert:transition-[display]">
          <HeldContent isHeld={!isShown}>{children}</HeldContent>
        </div>
      </Activity>
    </div>
  );
}
