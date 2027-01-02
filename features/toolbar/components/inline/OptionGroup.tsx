import type { ComponentType } from 'react';
import { ToggleGroup, ToggleGroupItem } from '@thinkix/ui';

interface OptionGroupProps<Value extends string> {
  label: string;
  options: readonly { value: Value; label: string; icon: ComponentType<{ className?: string }> }[];
  value?: string;
  onChange: (value: Value) => void;
}

export function OptionGroup<Value extends string>({ label, options, value, onChange }: OptionGroupProps<Value>) {
  return (
    <ToggleGroup aria-label={label} className="flex gap-1" onValueChange={onChange} value={value as Value}>
      {options.map(({ value: option, label: name, icon: Icon }) => (
        <ToggleGroupItem aria-label={name} key={option} title={name} value={option}>
          <Icon className="size-4.5" />
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
