'use client';

import type { ComponentProps } from 'react';
import { ToggleGroup as ToggleGroupPrimitive } from 'radix-ui';
import { cn } from '../../lib/utils';

interface ToggleGroupProps<Value extends string>
  extends Omit<ComponentProps<'div'>, 'defaultValue' | 'dir' | 'onChange'> {
  value?: Value;
  onValueChange: (value: Value) => void;
}

/** A row of choices where one is always on. */
export function ToggleGroup<Value extends string>({ value = '' as Value, onValueChange, ...props }: ToggleGroupProps<Value>) {
  return (
    <ToggleGroupPrimitive.Root
      onValueChange={(next) => next && onValueChange(next as Value)}
      type="single"
      value={value}
      {...props}
    />
  );
}

export function ToggleGroupItem({ className, ...props }: ComponentProps<typeof ToggleGroupPrimitive.Item>) {
  return (
    <ToggleGroupPrimitive.Item
      className={cn(
        'inline-flex size-8 items-center justify-center rounded-md outline-none transition-colors duration-150 hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring data-[state=on]:bg-accent data-[state=on]:text-accent-foreground',
        className,
      )}
      {...props}
    />
  );
}
