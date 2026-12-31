import { useId, type KeyboardEvent, type ReactNode } from 'react';
import { Textarea } from '@thinkix/ui';
import { isShortcut } from '@/features/board/utils/keyboard';

interface SourceFieldProps {
  label: string;
  source: string;
  onSourceChange: (source: string) => void;
  onSubmit?: () => void;
  toolbar?: ReactNode;
}

export function SourceField({ label, source, onSourceChange, onSubmit, toolbar }: SourceFieldProps) {
  const id = useId();

  const handleKeyDown = (event: KeyboardEvent) => {
    if (!isShortcut('mod+enter', event.nativeEvent)) return;
    event.preventDefault();
    onSubmit?.();
  };

  return (
    <>
      <div className="flex min-h-11 shrink-0 items-center justify-between gap-2 pr-2 pl-5">
        <label htmlFor={id} className="text-xs font-medium text-muted-foreground">
          {label}
        </label>
        {toolbar}
      </div>
      <Textarea
        id={id}
        className="min-h-0 flex-1 px-5 pb-4 font-mono text-[13px] leading-relaxed pointer-coarse:text-[16px]"
        value={source}
        onChange={(event) => onSourceChange(event.target.value)}
        onKeyDown={handleKeyDown}
        spellCheck={false}
      />
    </>
  );
}
