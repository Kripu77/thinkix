import type { KeyboardEvent } from 'react';
import { ArrowUpIcon, XIcon } from '@phosphor-icons/react';
import { useOptionalYjsCollaboration } from '@thinkix/collaboration';
import { Button, Hint, Textarea } from '@thinkix/ui';

const MAX_COMMENT_LENGTH = 5000;

interface CommentComposerProps {
  label: string;
  text: string;
  autoFocus?: boolean;
  onTextChange: (text: string) => void;
  onSend: (text: string) => void;
  onCancel?: () => void;
}

export function CommentComposer({ label, text, autoFocus, onTextChange, onSend, onCancel }: CommentComposerProps) {
  // Liveblocks drops a comment that never reaches it.
  const isOnline = useOptionalYjsCollaboration()?.isConnected ?? false;
  const canSend = isOnline && text.trim() !== '';

  const send = () => {
    if (canSend) onSend(text.trim());
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    send();
  };

  return (
    <>
      <div className="flex items-end gap-1.5">
        <Textarea
          aria-label={label}
          autoFocus={autoFocus}
          className="field-sizing-content max-h-40 min-h-7 py-1"
          maxLength={MAX_COMMENT_LENGTH}
          onChange={(event) => onTextChange(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={label}
          rows={1}
          value={text}
        />
        {onCancel && (
          <Hint label="Cancel">
            <Button aria-label="Cancel" onClick={onCancel} size="icon-sm" variant="ghost">
              <XIcon />
            </Button>
          </Hint>
        )}
        <Hint label="Send" shortcut="↵">
          <Button aria-label="Send" disabled={!canSend} onClick={send} size="icon-sm">
            <ArrowUpIcon />
          </Button>
        </Hint>
      </div>
      {!isOnline && (
        <p className="pt-1 text-xs text-muted-foreground" role="status">
          You’re offline. Your comment is kept here until you can send it.
        </p>
      )}
    </>
  );
}
