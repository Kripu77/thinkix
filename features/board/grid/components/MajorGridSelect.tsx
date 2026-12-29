'use client';

import { cn } from '@thinkix/ui';

interface MajorGridSelectProps {
  readonly checked: boolean;
  readonly onChange: (checked: boolean) => void;
}

export function MajorGridSelect({
  checked,
  onChange,
}: MajorGridSelectProps) {
  return (
    <div className="flex items-center justify-between" data-testid="major-grid-select">
      <span className="text-xs text-muted-foreground">Major lines</span>
      <button
        type="button"
        role="switch"
        aria-label="Major Grid"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent',
          'transition-colors duration-150 ease-out',
          'outline-none focus-visible:ring-2 focus-visible:ring-ring',
          checked ? 'bg-primary' : 'bg-input'
        )}
      >
        <span
          className={cn(
            'pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm',
            'transition-transform duration-150 ease-out',
            checked ? 'translate-x-4' : 'translate-x-0'
          )}
        />
      </button>
    </div>
  );
}
