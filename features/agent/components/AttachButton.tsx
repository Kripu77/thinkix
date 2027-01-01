import { PaperclipIcon } from '@phosphor-icons/react';
import { HintButton } from '@thinkix/ui';
import { useRef } from 'react';

export function AttachButton({ onAttach }: { onAttach: (files: File[]) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <>
      <HintButton label="Attach files" onClick={() => inputRef.current?.click()} type="button">
        <PaperclipIcon />
      </HintButton>
      <input
        aria-label="Files to attach"
        hidden
        multiple
        onChange={({ target }) => {
          onAttach([...(target.files ?? [])]);
          target.value = '';
        }}
        ref={inputRef}
        type="file"
      />
    </>
  );
}
