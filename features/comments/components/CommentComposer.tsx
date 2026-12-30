import type { KeyboardEvent } from 'react';
import { ArrowUpIcon, XIcon } from '@phosphor-icons/react';
import { HintButton, Textarea } from '@thinkix/ui';

const MAX_COMMENT_LENGTH = 5000;

interface CommentComposerProps {
  label: string;
  text: string;
  autoFocus?: boolean;
  isDisabled?: boolean;
  onTextChange: (text: string) => void;
  onSend: (text: string) => void;
  onCancel?: () => void;
}

export function CommentComposer({ label, text, autoFocus, isDisabled, onTextChange, onSend, onCancel }: CommentComposerProps) {
  const canSend = !isDisabled && text.trim() !== '';

  const send = () => {
    if (canSend) onSend(text.trim());
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    send();
  };

  return (
    <div className="flex items-end gap-1.5">
      <Textarea
        aria-label={label}
        autoFocus={autoFocus}
        className="field-sizing-content max-h-40 min-h-7 py-1 pointer-coarse:min-h-11 pointer-coarse:py-2.5"
        maxLength={MAX_COMMENT_LENGTH}
        onChange={(event) => onTextChange(event.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={label}
        rows={1}
        value={text}
      />
      {onCancel && (
        <HintButton label="Cancel" onClick={onCancel}>
          <XIcon />
        </HintButton>
      )}
      <HintButton disabled={!canSend} label="Send" onClick={send} shortcut="enter" variant="default">
        <ArrowUpIcon />
      </HintButton>
    </div>
  );
}
