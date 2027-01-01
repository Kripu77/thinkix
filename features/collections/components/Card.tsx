import { useDraggable } from '@thinkix/ui/lib/drag';
import { CheckIcon } from '@phosphor-icons/react';
import * as m from 'motion/react-m';
import type { Collection, Tag } from '@thinkix/collections';
import { cn } from '@thinkix/ui';
import { GLIDE, SOFT } from '@thinkix/ui/lib/spring';
import { renameBoard } from '../actions';
import { openFromCard } from '../flight';
import { openPanel, setLibrary, useLibrary } from '../store';
import type { ListedBoard } from '../use-boards';
import { sayTime } from '../words';
import { BoardPicture, FarPicture } from './BoardPicture';
import { BareGlyph, Dot } from './Glyph';
import { MoreButton } from './MoreButton';
import { Typing } from './Typing';

const LIFT = { rest: { y: 0 }, lit: { y: -2 } };
const DEEPEN = { rest: { opacity: 0, y: 0 }, lit: { opacity: 0.8, y: -2 } };
const MAX_BOARD_NAME = 200;
const WORDS_HEIGHT = 48;

export const getCardHeight = (width: number) => width / 1.6 + WORDS_HEIGHT;

interface CardProps {
  board: ListedBoard;
  home?: Collection;
  tags: Tag[];
  isCurrent: boolean;
  isLifted: boolean;
  problem?: string;
  layoutId?: string;
  onPick: (id: string, withRange: boolean) => void;
}

export function Card({ board, home, tags, isCurrent, isLifted, problem, layoutId, onPick }: CardProps) {
  const { id, updatedAt } = board;
  const name = board.name || 'Untitled';
  const isPicked = useLibrary((state) => state.pickedIds.includes(id));
  const isPicking = useLibrary((state) => state.pickedIds.length > 0);
  const isRenaming = useLibrary(({ renaming }) => renaming !== undefined && 'boardId' in renaming && renaming.boardId === id);
  const isFlying = useLibrary(({ flight }) => flight?.boardId === id && flight.from !== undefined);
  const { setNodeRef, listeners } = useDraggable({ id, disabled: isRenaming });

  const open = (event: React.MouseEvent) => {
    if (isPicking || event.metaKey || event.ctrlKey || event.shiftKey) onPick(id, event.shiftKey);
    else openFromCard({ id, name });
  };
  const finishRenaming = (typed?: string) => {
    setLibrary({ renaming: undefined });
    if (typed) void renameBoard(id, typed);
  };
  const words = (
    <span className="mt-2.5 block h-5 truncate px-0.5 text-sm font-medium">{name}</span>
  );

  return (
    <m.div
      className={cn('group relative select-none [-webkit-touch-callout:none]', isLifted && 'opacity-30', isFlying && 'opacity-0')}
      data-card={id}
      initial="rest"
      onContextMenu={(event) => {
        event.preventDefault();
        if (isPicking || (event.nativeEvent as PointerEvent).pointerType === 'touch') return;
        openPanel({ kind: 'board', boardId: id, opener: event.currentTarget.querySelector('[data-open]')!, point: { x: event.clientX, y: event.clientY } });
      }}
      ref={setNodeRef}
      whileHover="lit"
    >
      <button
        aria-describedby={`about-${id}`}
        aria-label={isRenaming ? name : undefined}
        className="group/open block w-full text-left outline-none"
        data-open={id}
        onClick={open}
        type="button"
        {...listeners}
      >
        <m.span aria-hidden className="absolute inset-x-0 top-0 aspect-16/10 rounded-xl shadow-float" transition={SOFT} variants={DEEPEN} />
        <m.span
          className="relative block rounded-xl group-focus-visible/open:ring-2 group-focus-visible/open:ring-ring group-focus-visible/open:ring-offset-4 group-focus-visible/open:ring-offset-background"
          transition={SOFT}
          variants={LIFT}
        >
          <m.span
            className={cn(
              'block aspect-16/10 overflow-hidden rounded-xl shadow-rest',
              isPicked && 'scale-98 ring-2 ring-spark ring-offset-2 ring-offset-background',
            )}
            data-shot={id}
            layoutId={layoutId}
            transition={GLIDE}
          >
            {updatedAt === undefined ? <FarPicture /> : <BoardPicture boardId={id} />}
          </m.span>
        </m.span>
        {!isRenaming && words}
      </button>
      {isRenaming && (
        <span className="relative mt-2.5 flex h-5 px-0.5 text-sm shadow-[0_2px_0_var(--ring)]">
          <Typing initialName={name} label={`Rename ${name}`} maxLength={MAX_BOARD_NAME} onDone={finishRenaming} />
        </span>
      )}
      <span className="flex h-4.5 items-center gap-2.5 overflow-hidden px-0.5 text-xs whitespace-nowrap text-muted-foreground" id={`about-${id}`}>
        {home && (
          <span className="flex max-w-1/2 shrink-0 items-center gap-1" title={home.name}>
            <BareGlyph {...home} className="size-3.5" />
            <span className="sr-only">In</span>
            <span className="truncate">{home.name}</span>
          </span>
        )}
        {isCurrent ? <span className="font-medium text-foreground">Open now</span> : <span>{updatedAt ? sayTime(updatedAt) : 'On another device'}</span>}
        {problem && <span title={problem}>Not synced</span>}
        {tags.map((tag) => (
          <span className="flex items-center gap-1.5" key={tag.id}>
            <Dot className="size-1.5" color={tag.color} />
            {tag.name}
          </span>
        ))}
      </span>
      <button
        aria-checked={isPicked}
        aria-label={`Select ${name}`}
        className={cn(
          'absolute top-0 left-0 grid size-10 place-items-center opacity-0 outline-none transition-opacity delay-70 duration-200 group-hover:opacity-100 group-focus-within:opacity-100 pointer-coarse:size-11',
          isPicking ? 'opacity-100' : 'pointer-coarse:hidden',
        )}
        onClick={(event) => onPick(id, event.shiftKey)}
        role="checkbox"
        type="button"
      >
        <span
          className={cn(
            'grid size-5 place-items-center rounded-full border-[1.5px] border-foreground/35 bg-popover/90 text-transparent transition-colors duration-150',
            isPicked && 'border-spark bg-spark text-background',
          )}
        >
          <CheckIcon className="size-3" weight="bold" />
        </span>
      </button>
      {!isPicking && (
        <MoreButton
          className="absolute top-2 right-2 bg-popover/90 shadow-rest compact:top-auto compact:-right-1 compact:bottom-0 compact:bg-transparent compact:shadow-none"
          label={`More for ${name}`}
          panel={{ kind: 'board', boardId: id }}
        />
      )}
    </m.div>
  );
}

