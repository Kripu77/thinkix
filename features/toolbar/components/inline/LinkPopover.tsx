import { useState, type FormEvent } from 'react';
import { useBoard } from '@plait-board/react-board';
import type { PlaitElement } from '@plait/core';
import { LinkSimpleIcon } from '@phosphor-icons/react';
import { getLink, readAddress } from '@thinkix/plait-utils';
import { Button, Input } from '@thinkix/ui';
import { focusBoard } from '@/features/board/plugins/with-board-focus';
import { addLink } from '@/features/links/add-link';
import { closeLink, showLinkField, useLinkStore } from '@/features/links/link-store';
import { InlinePopover } from './InlinePopover';

function LinkField({ element }: { element: PlaitElement }) {
  const board = useBoard();
  const url = getLink(element, board)?.url;
  const [isWrong, setIsWrong] = useState(false);

  const leaveField = () => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    focusBoard(board);
  };

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const typed = String(new FormData(event.currentTarget).get('address'));
    const address = readAddress(typed, true);
    setIsWrong(address === null);
    if (!address) return;
    closeLink();
    if (address !== url) addLink(board, element, address);
    leaveField();
  };

  return (
    <form
      className="flex flex-wrap gap-2"
      onKeyDown={({ key }) => key === 'Escape' && leaveField()}
      onSubmit={save}
    >
      <Input
        aria-describedby={isWrong ? 'link-problem' : undefined}
        aria-invalid={isWrong}
        aria-label="Address"
        autoCapitalize="none"
        autoComplete="off"
        autoFocus
        className="min-w-0 flex-1"
        defaultValue={url}
        inputMode="url"
        name="address"
        onChange={() => setIsWrong(false)}
        onFocus={({ target }) => target.select()}
        placeholder="example.com"
        spellCheck={false}
      />
      <Button size="sm" type="submit">
        {url ? 'Save' : 'Add'}
      </Button>
      {isWrong && (
        <p className="w-full px-1 text-xs text-destructive" id="link-problem" role="alert">
          That is not a web or email address.
        </p>
      )}
    </form>
  );
}

export function LinkPopover({ element }: { element: PlaitElement }) {
  const isOpen = useLinkStore(({ openId, view }) => openId === element.id && view === 'field');
  return (
    <InlinePopover
      label="Link"
      onCloseAutoFocus={(event) => event.preventDefault()}
      onOpenChange={(isOpening) => (isOpening ? showLinkField(element.id) : closeLink())}
      open={isOpen}
      trigger={<LinkSimpleIcon className="size-4.5" />}
    >
      <LinkField element={element} />
    </InlinePopover>
  );
}
