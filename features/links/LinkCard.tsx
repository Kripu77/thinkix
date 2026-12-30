'use client';

import { useEffect, useMemo, useRef, type Ref } from 'react';
import { useBoard } from '@plait-board/react-board';
import { PlaitBoard, PlaitElement, PlaitPointerType, Transforms, getElementById } from '@plait/core';
import { ArrowSquareOutIcon, CopyIcon, GlobeSimpleIcon, LinkBreakIcon, PencilSimpleIcon } from '@phosphor-icons/react';
import { getLink, getSiteName, setLink, type Link } from '@thinkix/plait-utils';
import { Button, HintButton, Popover, PopoverAnchor, PopoverContent, toast } from '@thinkix/ui';
import { useBoardState } from '@/features/board/hooks/use-board-state';
import { blurBoard, focusBoard } from '@/features/board/plugins/with-board-focus';
import { useIsInTalk } from '@/features/present/present-store';
import { closeLink, findLinkedId, showLinkCard, showLinkField, useLinkStore } from './link-store';

const PEEK_MS = 300;
const MAX_CLICK_MOVE = 5;
const LINK_POINTERS = [PlaitPointerType.selection, PlaitPointerType.hand];

function useLinkIcons(board: PlaitBoard) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const press = useRef({ x: 0, y: 0 });

  const peek = useMemo(
    () => ({
      stay: () => clearTimeout(timer.current),
      show: (id: string) => {
        clearTimeout(timer.current);
        timer.current = setTimeout(() => useLinkStore.getState().openId ?? showLinkCard(id, true), PEEK_MS);
      },
      leave: () => {
        clearTimeout(timer.current);
        timer.current = setTimeout(() => useLinkStore.getState().isPeek && closeLink(), PEEK_MS);
      },
    }),
    [],
  );

  useEffect(() => {
    const container = PlaitBoard.getViewportContainer(board);
    const watch = new AbortController();
    const { signal } = watch;
    const isFree = () => PlaitBoard.isInPointer(board, LINK_POINTERS);
    const getMove = ({ clientX, clientY }: MouseEvent) => Math.hypot(clientX - press.current.x, clientY - press.current.y);

    container.addEventListener('pointerdown', ({ x, y }) => (press.current = { x, y }), { capture: true, signal });
    container.addEventListener(
      'click',
      (event) => {
        const id = findLinkedId(event.target);
        if (!id || !isFree() || getMove(event) > MAX_CLICK_MOVE) return;
        peek.stay();
        showLinkCard(id);
      },
      { signal },
    );
    container.addEventListener(
      'pointerover',
      (event) => {
        if (event.pointerType !== 'mouse') return;
        const id = findLinkedId(event.target);
        // An icon can appear under a mouse that rests.
        const hasMoved = getMove(event) > 0;
        if (id && hasMoved && event.buttons === 0 && isFree()) peek.show(id);
        else peek.leave();
      },
      { signal },
    );
    return () => {
      watch.abort();
      peek.stay();
      closeLink();
    };
  }, [board, peek]);

  return peek;
}

interface CardContentProps {
  element: PlaitElement;
  link: Link;
  openRef: Ref<HTMLAnchorElement>;
}

function CardContent({ element, link: { url, title, src }, openRef }: CardContentProps) {
  const board = useBoard();
  const isInTalk = useIsInTalk();

  const copy = () =>
    navigator.clipboard.writeText(url).then(
      () => toast('Link copied'),
      () => toast('The link could not be copied'),
    );
  const edit = () => {
    Transforms.addSelectionWithTemporaryElements(board, [element]);
    showLinkField(element.id);
  };
  const remove = () => {
    closeLink();
    setLink(board, element, null);
  };

  return (
    <>
      <div className="flex gap-2.5 p-1">
        {src ? (
          <span className="mt-0.5 size-5 shrink-0 bg-contain bg-no-repeat" style={{ backgroundImage: `url("${src}")` }} />
        ) : (
          <GlobeSimpleIcon className="mt-0.5 size-5 shrink-0" />
        )}
        <div className="min-w-0">
          <p className="line-clamp-3 text-sm font-medium wrap-anywhere">{title ?? getSiteName(url)}</p>
          <p className="truncate text-xs text-muted-foreground">{url}</p>
        </div>
      </div>
      <div className="mt-1.5 flex items-center gap-1">
        <Button asChild className="mr-auto" size="sm">
          <a href={url} onClick={closeLink} ref={openRef} rel="noopener" target="_blank">
            <ArrowSquareOutIcon />
            Open
          </a>
        </Button>
        <HintButton label="Copy" onClick={copy}>
          <CopyIcon className="size-4.5" />
        </HintButton>
        {!isInTalk && (
          <>
            <HintButton label="Edit" onClick={edit}>
              <PencilSimpleIcon className="size-4.5" />
            </HintButton>
            <HintButton label="Remove" onClick={remove}>
              <LinkBreakIcon className="size-4.5" />
            </HintButton>
          </>
        )}
      </div>
    </>
  );
}

function BoardLinkCard() {
  const board = useBoard();
  const isInTalk = useIsInTalk();
  const peek = useLinkIcons(board);
  const { openId, view, isPeek } = useLinkStore();
  const openRef = useRef<HTMLAnchorElement>(null);
  const element = openId ? getElementById(board, openId) : undefined;
  const link = element && view === 'card' ? getLink(element, board) : undefined;
  const isGone = openId !== null && (!element || (view === 'card' && !link));

  useEffect(() => {
    if (isGone) closeLink();
  }, [isGone]);

  const anchor = useMemo(
    () => ({
      current: {
        getBoundingClientRect: () => {
          const owner = openId ? getElementById(board, openId) : undefined;
          const group = owner && PlaitElement.hasMounted(owner) ? PlaitElement.getElementG(owner) : undefined;
          return (group?.querySelector('[data-link]') ?? group)?.getBoundingClientRect() ?? new DOMRect();
        },
      },
    }),
    [board, openId],
  );

  return (
    <Popover onOpenChange={(isOpen) => isOpen || closeLink()} open={link !== undefined}>
      <PopoverAnchor virtualRef={anchor} />
      <PopoverContent
        aria-label="Link"
        className="ph-no-capture w-72"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          if (!isInTalk) focusBoard(board);
        }}
        onFocus={() => blurBoard(board)}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          if (!isPeek) openRef.current?.focus();
        }}
        onPointerDownOutside={(event) => findLinkedId(event.target) && event.preventDefault()}
        onPointerEnter={peek.stay}
        onPointerLeave={peek.leave}
        side="bottom"
        updatePositionStrategy="always"
      >
        {element && link && <CardContent element={element} link={link} openRef={openRef} />}
      </PopoverContent>
    </Popover>
  );
}

export function LinkCard() {
  const board = useBoard();
  const { board: mountedBoard } = useBoardState();
  return mountedBoard === board ? <BoardLinkCard /> : null;
}
