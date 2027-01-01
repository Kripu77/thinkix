import { useDroppable } from '@thinkix/ui/lib/drag';
import { PlusIcon } from '@phosphor-icons/react';
import * as m from 'motion/react-m';
import type { Collection } from '@thinkix/collections';
import { cn } from '@thinkix/ui';
import { GLIDE, SOFT } from '@thinkix/ui/lib/spring';
import { openPanel, setLibrary, showView, useLibrary, type NewCollection } from '../store';
import type { ListedBoard } from '../use-boards';
import { countBoards, ONE } from '../words';
import { BoardPicture, FarPicture } from './BoardPicture';
import { NEW } from './CollectionRow';
import { Glyph, toTint } from './Glyph';
import { MoreButton } from './MoreButton';
import { NewCollectionField, RenameCollection } from './NewCollection';

const SHEETS = 3;

const LEAVES = {
  back: { rest: { rotate: -13, x: -18, y: 6 }, lit: { rotate: -16, x: -22, y: 2 }, over: { rotate: -20, x: -28, y: -4 } },
  side: { rest: { rotate: 13, x: 18, y: 6 }, lit: { rotate: 16, x: 22, y: 2 }, over: { rotate: 20, x: 28, y: -4 } },
  front: { rest: { rotate: 0, x: 0, y: -4 }, lit: { rotate: 0, x: 0, y: -9 }, over: { rotate: 0, x: 0, y: 14 } },
  left: { rest: { rotate: -8, x: -10, y: 0 }, lit: { rotate: -12, x: -14, y: 0 }, over: { rotate: -20, x: -28, y: -4 } },
  right: { rest: { rotate: 7, x: 10, y: -4 }, lit: { rotate: 11, x: 14, y: -10 }, over: { rotate: 20, x: 28, y: -4 } },
};
const PLACES = { 1: ['front'], 2: ['left', 'right'], 3: ['back', 'side', 'front'] } as const;

export const toLeafId = (collectionId: string, boardId: string) => `leaf:${collectionId}:${boardId}`;
export const readFan = (boards: ListedBoard[]) => boards.slice(0, SHEETS);

export function Fan({ collectionId, boards, className }: { collectionId: string; boards: ListedBoard[]; className?: string }) {
  const [first, ...others] = readFan(boards);
  const leaves: (ListedBoard | undefined)[] = first ? [...others, first] : Array.from({ length: SHEETS });
  const places = PLACES[leaves.length as keyof typeof PLACES];
  return (
    <span aria-hidden className={cn('absolute inset-x-0 top-0 bottom-13 [clip-path:inset(-2.5rem_-1.25rem_0)]', className)}>
      {leaves.map((board, index) => (
        <m.span
          className={cn(
            'absolute -bottom-5.5 left-1/2 -ml-15.5 h-20.5 w-31 origin-[50%_130%] overflow-hidden rounded-md compact:-ml-13.5 compact:h-18 compact:w-27',
            board ? 'bg-card shadow-float' : 'border-[1.5px] border-(--tint)/25 bg-(--tint)/8',
          )}
          key={board?.id ?? index}
          layoutId={board && toLeafId(collectionId, board.id)}
          transition={SOFT}
          variants={LEAVES[places[index]]}
        >
          {board && (board.updatedAt === undefined ? <FarPicture className="size-full" /> : <BoardPicture boardId={board.id} className="size-full" />)}
        </m.span>
      ))}
    </span>
  );
}

const TILE =
  'group relative flex h-full w-full flex-col justify-end rounded-2xl bg-card bg-linear-to-b from-(--tint)/13 via-(--tint)/4 via-72% to-transparent shadow-rest transition-shadow hover-soft';
const FOOT = 'relative flex h-13 items-center gap-2.5 rounded-b-2xl border-t border-(--tint)/10 bg-card px-3.5 text-sm font-medium';

interface TileProps {
  collection: Collection;
  collections: Collection[];
  boards: ListedBoard[];
}

export function Tile({ collection, collections, boards }: TileProps) {
  const { id, name, color } = collection;
  const isRenaming = useLibrary(({ renaming }) => renaming !== undefined && 'collectionId' in renaming && renaming.collectionId === id && renaming.place === 'tile');
  const { setNodeRef, isOver, active } = useDroppable({ id: `tile:${id}`, data: { target: id }, disabled: isRenaming });

  return (
    <m.div
      animate={isOver ? 'over' : 'rest'}
      className={cn(TILE, 'hover:shadow-float', isRenaming && 'ring-[1.5px] ring-ring', active && 'ring-1 ring-(--tint)/35', isOver && 'scale-103 ring-2 ring-(--tint)')}
      data-drop
      data-tile={id}
      initial="rest"
      onContextMenu={(event) => {
        event.preventDefault();
        openPanel({ kind: 'collection', collectionId: id, opener: event.currentTarget, point: { x: event.clientX, y: event.clientY } });
      }}
      ref={setNodeRef}
      style={toTint(color)}
      whileHover={isOver ? 'over' : 'lit'}
    >
      <Fan boards={boards} collectionId={id} />
      <div className={FOOT}>
        <m.span layoutId={`icon:${id}`} transition={GLIDE}>
          <Glyph {...collection} />
        </m.span>
        {isRenaming ? (
          <RenameCollection collection={collection} collections={collections} />
        ) : (
          <>
            <span className="min-w-0 flex-1 truncate">{name}</span>
            <span className="font-normal text-muted-foreground tabular-nums">{boards.length}</span>
          </>
        )}
      </div>
      {!isRenaming && (
        <>
          <button
            aria-label={`${name}, ${countBoards(boards.length)}`}
            className="absolute inset-0 rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            data-go
            onClick={() => showView(id)}
            type="button"
          />
          <MoreButton className="absolute top-2 right-2 bg-popover/90 shadow-rest" label={`More for ${name}`} panel={{ kind: 'collection', collectionId: id }} />
        </>
      )}
    </m.div>
  );
}

interface NewTileProps {
  isFirst: boolean;
  making?: NewCollection;
  collections: Collection[];
  makingBoards: ListedBoard[];
}

export function NewTile({ isFirst, making, collections, makingBoards }: NewTileProps) {
  const { setNodeRef, isOver, active } = useDroppable({ id: 'tile:new', data: { target: NEW }, disabled: making !== undefined });

  if (making) {
    return (
      <NewCollectionField collections={collections} making={making}>
        {(look, glyph, field) => (
          <m.div animate="rest" className={cn(TILE, 'shadow-float ring-[1.5px] ring-ring')} initial="rest" style={toTint(look.color)}>
            <Fan boards={makingBoards} collectionId={NEW} />
            <div className={FOOT}>
              {glyph}
              {field}
            </div>
          </m.div>
        )}
      </NewCollectionField>
    );
  }
  return (
    <button
      className={cn(
        'grid h-full w-full place-content-center justify-items-center gap-2 rounded-2xl border-[1.5px] border-dashed border-input px-5 text-sm font-medium text-muted-foreground transition-colors outline-none hover-soft hover:border-muted-foreground hover:bg-foreground/2 focus-visible:ring-2 focus-visible:ring-ring',
        active && 'border-muted-foreground',
        isOver && 'scale-103 border-spark bg-spark/7',
      )}
      data-drop
      data-go
      data-tile={NEW}
      onClick={() => setLibrary({ making: { place: 'tile', boardIds: [] } })}
      ref={setNodeRef}
      type="button"
    >
      <PlusIcon className="size-5" />
      New {ONE}
      {isFirst && <small className="text-xs font-normal">Drag boards here to keep them together</small>}
    </button>
  );
}
