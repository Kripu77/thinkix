import { DndContext, MouseSensor, TouchSensor, useSensor, useSensors, type CollisionDetection, type DragEndEvent, type DragMoveEvent, type DragStartEvent } from '@thinkix/ui/lib/drag';
import { useTransform } from 'motion/react';
import * as m from 'motion/react-m';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useBoardStore } from '@thinkix/storage';
import { useCollections } from '@thinkix/storage/collections';
import { NO_COLLECTIONS, type Collection, type Tag } from '@thinkix/collections';
import { cn, useIsCompact } from '@thinkix/ui';
import { LongList, type LongListHandle } from '@thinkix/ui/components/ui/long-list';
import { findBoardName, moveBoards, tagBoards } from '../actions';
import { findShot, landOnCard, share } from '../flight';
import { forgetMissing, setLibrary, togglePicked, useLibrary } from '../store';
import { useFindProblem, useBoardsByCollection, useCollectionPages, useShownBoards, type ListedBoard } from '../use-boards';
import { usePageKeys } from '../use-page-keys';
import { useMarquee } from '../use-marquee';
import { countBoards, TITLE } from '../words';
import { Card, getCardHeight } from './Card';
import { ALL, CollectionRow, NEW } from './CollectionRow';
import { Ghost, type Lifted } from './Ghost';
import { Lead } from './Lead';
import { NothingHere } from './NothingHere';
import { PageHead } from './PageHead';
import { SelectionBar } from './SelectionBar';
import { TagRow } from './TagRow';
import { NewTile, readFan, Tile, toLeafId } from './Tile';

const HOLD_MS = 380;
const DRAG_START = 5;
const TILES_END = 60;

const ANNOUNCEMENTS = {
  onDragStart: ({ active }: Pick<DragStartEvent, 'active'>) => `Moving ${findBoardName(String(active.id))}`,
  onDragOver: () => undefined,
  onDragEnd: () => undefined,
  onDragCancel: () => 'Put back',
};

// Letting go of the mouse after Esc would still click the card.
function ignoreNextClick(): void {
  const listening = new AbortController();
  const options = { capture: true, signal: listening.signal };
  window.addEventListener('pointerdown', () => listening.abort(), options);
  window.addEventListener('click', (event) => event.detail > 0 && event.stopPropagation(), options);
}

const findUnderPointer: CollisionDetection = ({ pointerCoordinates, droppableContainers }) => {
  if (!pointerCoordinates) return [];
  const place = document.elementFromPoint(pointerCoordinates.x, pointerCoordinates.y)?.closest('[data-drop]');
  const found = place && droppableContainers.find(({ node }) => node.current === place);
  return found ? [{ id: found.id }] : [];
};

const isInView = (element: Element, view: Element) => {
  const { top, bottom } = element.getBoundingClientRect();
  const box = view.getBoundingClientRect();
  return top > box.top + TILES_END && bottom < box.bottom;
};

export function BoardsPage() {
  const saved = useCollections();
  const state = saved ?? NO_COLLECTIONS;
  const { collections, tags, collectionOf, tagsOf } = state;
  const { view, query, making, flight } = useLibrary();
  const { pages, readAllIds, isWanted } = useShownBoards(state);
  const collectionPages = useCollectionPages(state);
  const boardsIn = useBoardsByCollection(state);
  const currentBoard = useBoardStore((store) => store.currentBoard);
  const findProblem = useFindProblem();
  const isCompact = useIsCompact();

  const bodyRef = useRef<HTMLDivElement>(null);
  const tilesRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<LongListHandle>(null);
  const isOver = useRef(false);
  const [lifted, setLifted] = useState<Lifted>();
  const [isPastTiles, setIsPastTiles] = useState(false);

  const isDragging = lifted !== undefined && !lifted.isDropped;
  const collection = query ? undefined : collections.find(({ id }) => id === view);
  const isHome = !collection && !query;
  const byId = useMemo(() => new Map<string, Collection | Tag>([...collections, ...tags].map((entry) => [entry.id, entry])), [collections, tags]);
  const findHome = (boardId: string) => byId.get(collectionOf.get(boardId) ?? '') as Collection | undefined;
  const fanIds = new Set(collection && readFan(boardsIn.get(collection.id) ?? []).map(({ id }) => id));
  const hasRow = collections.length > 0 && (!isHome || isPastTiles);

  useEffect(() => {
    if (saved) forgetMissing(saved);
  }, [saved]);

  useLayoutEffect(() => {
    bodyRef.current?.scrollTo(0, 0);
  }, [view, query]);

  const boardId = flight?.from ? undefined : flight?.boardId;
  useEffect(() => {
    if (!saved || !boardId || !currentBoard || pages.isPending) return;
    if (!isWanted(currentBoard)) return void setLibrary({ view: undefined, query: '', tagIds: [] });
    const index = pages.items.findIndex(({ id }) => id === boardId);
    if (index < 0 && pages.hasMore) return pages.readMore();
    const shot = findShot(boardId);
    if (index >= 0 && !(shot && isInView(shot, bodyRef.current!))) listRef.current?.scrollTo(index);
    const frame = requestAnimationFrame(() => requestAnimationFrame(() => landOnCard(boardId)));
    return () => cancelAnimationFrame(frame);
  }, [boardId, currentBoard, isWanted, pages, saved]);

  const pick = (id: string, withRange: boolean) => {
    const ids = pages.items.map((board) => board.id);
    const { lastPickedId, pickedIds } = useLibrary.getState();
    const from = lastPickedId ? ids.indexOf(lastPickedId) : -1;
    if (!withRange || from < 0) return togglePicked(id);
    const to = ids.indexOf(id);
    const between = ids.slice(Math.min(from, to), Math.max(from, to) + 1);
    setLibrary({ pickedIds: [...new Set([...pickedIds, ...between])], lastPickedId: id });
  };
  const startCollection = (boardIds: string[]) =>
    setLibrary({ making: { place: isHome && !isPastTiles && collectionPages.items.length === collections.length ? 'tile' : 'pill', boardIds } });

  usePageKeys({ isDragging, pick, readAllIds });
  const marquee = useMarquee(bodyRef);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: DRAG_START } }),
    useSensor(TouchSensor, { activationConstraint: { delay: HOLD_MS, tolerance: DRAG_START } }),
  );
  const hold = ({ active, activatorEvent }: DragStartEvent) => {
    const id = String(active.id);
    const isTouch = activatorEvent.type === 'touchstart';
    if (isTouch && !useLibrary.getState().pickedIds.includes(id)) togglePicked(id);
  };
  const lift = ({ active, activatorEvent, delta, over }: DragMoveEvent) => {
    isOver.current = over !== null;
    if (lifted && !lifted.isDropped) return;
    const shot = findShot(String(active.id));
    if (!shot || Math.hypot(delta.x, delta.y) < DRAG_START) return;
    const { pickedIds } = useLibrary.getState();
    const id = String(active.id);
    const ids = pickedIds.includes(id) ? [id, ...pickedIds.filter((picked) => picked !== id)] : [id];
    const { clientX, clientY } = activatorEvent instanceof MouseEvent ? activatorEvent : (activatorEvent as TouchEvent).touches[0];
    setLibrary({ panel: undefined });
    setLifted({ ids, from: shot.getBoundingClientRect(), pointer: { x: clientX + delta.x, y: clientY + delta.y } });
  };
  const drop = ({ over }: Pick<DragEndEvent, 'over'>) => {
    if (!lifted) return;
    const { target, tag } = (over?.data.current ?? {}) as { target?: string; tag?: Tag };
    const place = over ? new DOMRect(over.rect.left, over.rect.top, over.rect.width, over.rect.height) : undefined;
    setLifted({ ...lifted, target: place, isDropped: true });
    if (tag) {
      setLibrary({ pickedIds: [] });
      void tagBoards(lifted.ids, tag, true);
    } else if (target === NEW) startCollection(lifted.ids);
    else if (target) void moveBoards(lifted.ids, target === ALL ? undefined : target);
  };

  const shownTags = tags.filter(({ id }) => !collection || (boardsIn.get(collection.id) ?? []).some((board) => tagsOf.get(board.id)?.includes(id)));
  const foundCount = `${pages.hasMore ? 'More than ' : ''}${countBoards(pages.items.length)} found`;

  const tiles = (
    <LongList<Collection | typeof NEW>
      getHeight={() => (isCompact ? 156 : 168)}
      getKey={(entry) => (entry === NEW ? NEW : entry.id)}
      gap={isCompact ? { x: 12, y: 0 } : { x: 16, y: 16 }}
      isSideways={isCompact}
      label={TITLE}
      minWidth={isCompact ? 176 : 212}
      pages={{ ...collectionPages, items: collectionPages.hasMore ? collectionPages.items : [...collectionPages.items, NEW] }}
      scrollRef={isCompact ? tilesRef : bodyRef}
    >
      {(entry) =>
        entry === NEW ? (
          <NewTile collections={collections} making={making?.place === 'tile' ? making : undefined} />
        ) : (
          <Tile boards={boardsIn.get(entry.id) ?? []} collection={entry} collections={collections} />
        )
      }
    </LongList>
  );

  return (
    <m.section
      aria-label="Boards"
      className="absolute inset-0 z-60 flex flex-col bg-(--page) text-sm select-none soft-buttons [--page:var(--muted)] dark:[--page:var(--background)]"
      data-library-page
      inert={flight?.isToBoard}
      role="dialog"
      style={{ opacity: useTransform(share, [0.8, 1], [1, 0]) }}
      tabIndex={-1}
    >
      <PageHead />
      <DndContext
        accessibility={{ announcements: ANNOUNCEMENTS }}
        collisionDetection={findUnderPointer}
        onDragCancel={() => {
          ignoreNextClick();
          drop({ over: null });
        }}
        onDragEnd={drop}
        onDragMove={lift}
        onDragStart={hold}
        sensors={sensors}
      >
        <div className="relative min-h-0 flex-1">
          <CollectionRow boardsIn={boardsIn} collections={collections} isDragging={isDragging} isShown={hasRow} />
          <m.div
            className={cn('relative h-full overflow-y-auto overscroll-contain px-6 pt-2 pb-24 [scrollbar-width:thin] compact:px-4', !isHome && collections.length > 0 && 'pt-14')}
            layoutScroll
            onScroll={({ currentTarget }) => setIsPastTiles(isHome && currentTarget.scrollTop > (tilesRef.current?.offsetTop ?? 0) + (tilesRef.current?.offsetHeight ?? 0) - TILES_END)}
            ref={bodyRef}
            {...marquee.bodyProps}
          >
            <div className="mx-auto max-w-330" key={collection?.id ?? ALL}>
              {isHome && (
                <>
                  <h2 className="mb-3 font-medium text-muted-foreground">{TITLE}</h2>
                  <div className="mb-9 compact:-mx-4 compact:mb-4 compact:overflow-x-auto compact:px-4 compact:pb-3 compact:[scrollbar-width:none]" ref={tilesRef}>
                    {tiles}
                  </div>
                </>
              )}
              {collection && <Lead collection={collection} collections={collections} count={boardsIn.get(collection.id)?.length ?? 0} />}
              <div className="mb-3 flex min-h-7 items-center gap-3 empty:hidden">
                {!collection && <h2 className="shrink-0 font-medium text-muted-foreground">{query ? foundCount : 'Boards'}</h2>}
                <TagRow tags={shownTags} />
              </div>
              <LongList<ListedBoard>
                empty={<NothingHere collection={collection} />}
                gap={isCompact ? { x: 12, y: 20 } : { x: 20, y: 28 }}
                getHeight={getCardHeight}
                getKey={({ id }) => id}
                label="Boards"
                minColumns={isCompact ? 2 : 1}
                minWidth={276}
                pages={pages}
                ref={listRef}
                scrollRef={bodyRef}
              >
                {(board) => (
                  <Card
                    board={board}
                    home={collection ? undefined : findHome(board.id)}
                    isCurrent={board.id === currentBoard?.id}
                    isLifted={isDragging && lifted.ids.includes(board.id)}
                    layoutId={collection && fanIds.has(board.id) ? toLeafId(collection.id, board.id) : undefined}
                    onPick={pick}
                    problem={findProblem(board)}
                    tags={(tagsOf.get(board.id) ?? []).map((id) => byId.get(id)!)}
                  />
                )}
              </LongList>
            </div>
            {marquee.box}
          </m.div>
        </div>
        <SelectionBar />
        {lifted && createPortal(<Ghost isOver={isOver} lifted={lifted} onGone={() => setLifted(undefined)} />, document.body)}
      </DndContext>
    </m.section>
  );
}
