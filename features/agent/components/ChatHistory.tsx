'use client';

import { useState } from 'react';
import { ArrowUUpLeftIcon, CheckIcon, ClockCounterClockwiseIcon, TrashIcon } from '@phosphor-icons/react';
import {
  deleteChat,
  restoreChat,
  useBoardStore,
  useChats,
  type Chat,
  type ChatSummary,
} from '@thinkix/storage';
import {
  Button,
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  Popover,
  PopoverContent,
  PopoverTrigger,
  usesTouch,
} from '@thinkix/ui';

const DAY_MS = 86_400_000;

const PERIODS = [
  { heading: 'Today', maxDays: 0 },
  { heading: 'Yesterday', maxDays: 1 },
  { heading: 'Last 7 days', maxDays: 7 },
  { heading: 'Older', maxDays: Infinity },
];

const startOfDay = (time: number) => new Date(time).setHours(0, 0, 0, 0);

function getPeriod({ updatedAt }: ChatSummary) {
  const daysAgo = Math.round((startOfDay(Date.now()) - startOfDay(updatedAt)) / DAY_MS);
  return PERIODS.find(({ maxDays }) => daysAgo <= maxDays);
}

interface ChatListProps {
  openChatId: string;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
}

function ChatList({ openChatId, onSelect, onDelete }: ChatListProps) {
  const chats = useChats();
  const { boards, currentBoard } = useBoardStore();

  if (chats === undefined) return null;
  if (!chats?.length) {
    return (
      <p className="px-6 py-8 text-center text-sm text-balance text-muted-foreground">
        {chats ? 'Your chats will be kept here.' : 'This browser is not letting Thinkix keep chats.'}
      </p>
    );
  }

  const getOtherBoardName = ({ boardId }: ChatSummary) =>
    boardId === currentBoard?.id ? undefined : boards.find(({ id }) => id === boardId)?.name;

  const groups = PERIODS.map((period) => ({
    heading: period.heading,
    chats: chats.filter((chat) => getPeriod(chat) === period),
  })).filter((group) => group.chats.length > 0);

  return (
    <Command label="Past chats">
      <CommandInput autoFocus={!usesTouch()} placeholder="Search chats" />
      <CommandList>
        <CommandEmpty>Nothing found.</CommandEmpty>
        {groups.map((group) => (
          <CommandGroup heading={group.heading} key={group.heading}>
            {group.chats.map((chat) => (
              <CommandItem
                className="group pr-1"
                key={chat.id}
                keywords={[chat.title]}
                onSelect={() => onSelect(chat.id)}
                value={chat.id}
              >
                <span className="truncate" title={chat.title}>
                  {chat.title}
                </span>
                {chat.id === openChatId && <CheckIcon aria-label="Open now" />}
                <span className="ml-auto max-w-24 shrink-0 truncate text-xs text-muted-foreground">
                  {getOtherBoardName(chat)}
                </span>
                <Button
                  aria-label={`Delete ${chat.title}`}
                  className="size-6 text-muted-foreground opacity-0 group-hover:opacity-100 hover:text-destructive focus-visible:opacity-100 pointer-coarse:size-11 pointer-coarse:opacity-100"
                  onClick={(event) => {
                    event.stopPropagation();
                    onDelete(chat.id);
                  }}
                  onKeyDown={(event) => event.stopPropagation()}
                  size="icon"
                  variant="ghost"
                >
                  <TrashIcon className="size-3.5" />
                </Button>
              </CommandItem>
            ))}
          </CommandGroup>
        ))}
      </CommandList>
    </Command>
  );
}

interface ChatHistoryProps {
  openChatId: string;
  onOpen: (id: string) => void;
  onStart: () => void;
}

export function ChatHistory({ openChatId, onOpen, onStart }: ChatHistoryProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [deleted, setDeleted] = useState<Chat>();

  const handleSelect = (id: string) => {
    setIsOpen(false);
    onOpen(id);
  };

  const handleDelete = async (id: string) => {
    if (id === openChatId) onStart();
    setDeleted(await deleteChat(id));
  };

  const handleUndo = async () => {
    if (deleted) await restoreChat(deleted);
    setDeleted(undefined);
  };

  return (
    <Popover onOpenChange={setIsOpen} open={isOpen}>
      <PopoverTrigger asChild>
        <Button aria-label="Past chats" size="icon-sm" title="Past chats" variant="ghost">
          <ClockCounterClockwiseIcon />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="flex max-h-(--radix-popover-content-available-height) w-72 flex-col overflow-hidden p-0"
        data-testid="chat-history"
      >
        <ChatList onDelete={handleDelete} onSelect={handleSelect} openChatId={openChatId} />
        {deleted && (
          <div className="flex items-center justify-between border-t py-1 pr-1 pl-3 text-sm" role="status">
            Chat deleted
            <Button onClick={handleUndo} size="sm" variant="ghost">
              <ArrowUUpLeftIcon />
              Undo
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
