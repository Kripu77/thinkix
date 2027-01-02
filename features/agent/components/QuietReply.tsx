import { XIcon } from '@phosphor-icons/react';
import { Button, Popover, PopoverAnchor, PopoverContent } from '@thinkix/ui';
import { useBoardState } from '@/features/board/hooks/use-board-state';
import { ASK_BUTTON_ID, useAgentStore } from '../agent-store';
import { MessageResponse } from './ai-elements/message';

const STARTER = 'Change this drawing: ';

const askBar = {
  current: {
    getBoundingClientRect: () => document.getElementById(ASK_BUTTON_ID)?.parentElement?.getBoundingClientRect() ?? new DOMRect(),
  },
};

export function QuietReply() {
  const { isOpen, quietReply, askAbout } = useAgentStore();
  const { board } = useBoardState();
  const askForChange = () => askAbout(board?.children.map(({ id }) => id) ?? [], STARTER);
  const dismiss = () => useAgentStore.setState({ quietReply: undefined });

  if (!quietReply || isOpen) return null;
  return (
    <Popover onOpenChange={dismiss} open>
      <PopoverAnchor virtualRef={askBar} />
      <PopoverContent
        align="end"
        aria-label="Thinkix"
        className="w-80 rounded-xl p-3 pl-3.5"
        data-testid="quiet-reply"
        onFocusOutside={(event) => event.preventDefault()}
        onOpenAutoFocus={(event) => event.preventDefault()}
      >
        <div className="flex items-start gap-2">
          <div className="max-h-40 min-w-0 flex-1 overflow-y-auto text-sm" role="status">
            <MessageResponse>{quietReply}</MessageResponse>
          </div>
          <Button aria-label="Close" className="-mt-1 -mr-1 text-muted-foreground" onClick={dismiss} size="icon-sm" variant="ghost">
            <XIcon />
          </Button>
        </div>
        <Button className="mt-2.5" onClick={askForChange}>
          Ask for a change
        </Button>
      </PopoverContent>
    </Popover>
  );
}
