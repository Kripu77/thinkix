import type { ComponentProps, ReactNode, Ref } from 'react';
import { cn } from '@thinkix/ui';
import { ToolbarButton } from '@/features/toolbar/components/ToolbarButton';
import { THEME } from '@/shared/constants';

export const BarButton = (props: ComponentProps<typeof ToolbarButton>) => (
  <ToolbarButton className="max-sm:size-10 pointer-coarse:size-11 pointer-coarse:min-w-9 pointer-coarse:shrink" {...props} />
);

interface StageBarProps {
  label: string;
  testId: string;
  isIdle?: boolean;
  spokenPlace?: string;
  children: ReactNode;
  ref?: Ref<HTMLDivElement>;
}

export function StageBar({ label, testId, isIdle = false, spokenPlace, children, ref }: StageBarProps) {
  return (
    <div
      className={cn(
        'pointer-events-none absolute inset-x-0 bottom-[max(1rem,env(safe-area-inset-bottom))] z-50 flex justify-center px-2 transition-[opacity,translate] duration-200 in-inert:translate-y-2 starting:translate-y-2',
        isIdle && 'translate-y-2 opacity-0',
      )}
    >
      <div
        aria-label={label}
        className={cn(THEME.toolbar.container, 'pointer-events-auto max-w-full')}
        data-testid={testId}
        // A clicked button keeps the keyboard, and Space would press it again.
        onMouseDown={(event) => event.preventDefault()}
        ref={ref}
        role="toolbar"
      >
        {children}
      </div>
      <p aria-live="polite" className="sr-only">
        {spokenPlace}
      </p>
    </div>
  );
}
