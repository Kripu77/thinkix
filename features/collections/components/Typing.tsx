import { useEffect, useState, type Ref } from 'react';
import { MAX_NAME_LENGTH } from '@thinkix/collections';
import { cn, usesTouch } from '@thinkix/ui';

interface TypingProps {
  ref?: Ref<HTMLInputElement>;
  label: string;
  initialName?: string;
  maxLength?: number;
  className?: string;
  findProblem?: (name: string) => string | undefined;
  onChange?: (name: string) => void;
  onDone: (name?: string) => void;
}

export function Typing({ ref, label, initialName = '', maxLength = MAX_NAME_LENGTH, className, findProblem, onChange, onDone }: TypingProps) {
  const [name, setName] = useState(initialName);
  const [problem, setProblem] = useState<string>();

  useEffect(() => {
    const place = document.activeElement?.closest('[data-card], [data-tile], [data-lead]');
    return () => {
      if (document.activeElement === document.body) place?.querySelector<HTMLElement>('[data-open], [data-go], button')?.focus({ preventScroll: true });
    };
  }, []);

  const finish = (typed: string, wasEntered = false) => {
    const trimmed = typed.trim();
    const found = trimmed ? findProblem?.(trimmed) : undefined;
    if (found && wasEntered) setProblem(found);
    else onDone(found || trimmed === initialName ? undefined : trimmed || undefined);
  };

  return (
    <>
      <input
        aria-invalid={problem !== undefined}
        aria-label={label}
        autoComplete="off"
        autoFocus
        className={cn('relative z-10 min-w-0 flex-1 bg-transparent font-medium outline-none placeholder:text-muted-foreground', className)}
        maxLength={maxLength}
        onBlur={({ relatedTarget }) => !relatedTarget?.closest('[data-keeps-typing]') && finish(name)}
        onChange={({ target }) => {
          setProblem(undefined);
          setName(target.value);
          onChange?.(target.value);
        }}
        onFocus={({ target }) => !usesTouch() && target.select()}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
            // Or the same key press also presses the card that gets focus back.
            event.preventDefault();
            finish(name, true);
          }
          if (event.key === 'Escape') onDone();
        }}
        placeholder={label}
        ref={ref}
        value={name}
      />
      {problem && (
        <span className="absolute top-full left-3 z-10 mt-1 text-xs whitespace-nowrap text-destructive" role="alert">
          {problem}
        </span>
      )}
    </>
  );
}
