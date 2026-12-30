'use client';

import { useEffect, useMemo, useRef, type Ref } from 'react';
import { useBoard } from '@plait-board/react-board';
import { PlaitBoard, PlaitElement, PlaitPointerType, Transforms, getElementById } from '@plait/core';
import { ArrowSquareOutIcon, CopyIcon, GlobeSimpleIcon, LinkBreakIcon, PencilSimpleIcon, PlayIcon, StopIcon } from '@phosphor-icons/react';
import { getLink, getSiteName, getVideo, setLink, type Link } from '@thinkix/plait-utils';
import { getVideoAddress } from '@thinkix/shared';
import { Button, HintButton, Popover, PopoverAnchor, PopoverContent, toast } from '@thinkix/ui';
import { useBoardState } from '@/features/board/hooks/use-board-state';
import { blurBoard, focusBoard } from '@/features/board/plugins/with-board-focus';
import { useIsInTalk } from '@/features/present/present-store';
import { removeVideo } from '@/features/videos/set-video';
import { useClearOfPlayer } from '@/features/videos/use-clear-of-player';
import { playVideo, stopVideo, useVideoStore } from '@/features/videos/video-store';
import { closeLink, findLinkedId, findVideoId, showLinkCard, showLinkField, useLinkStore } from './link-store';
import { openTapped } from './open-tapped';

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
        if (!isFree() || getMove(event) > MAX_CLICK_MOVE) return;
        peek.stay();
        openTapped(board, event.target);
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
  isVideo: boolean;
  openRef: Ref<HTMLElement>;
}

function PlayButton({ element, ref }: { element: PlaitElement; ref: Ref<HTMLElement> }) {
  const isPlaying = useVideoStore(({ playing }) => playing?.elementId === element.id);
  const change = () => {
    closeLink();
    if (isPlaying) stopVideo();
    else playVideo(element);
  };
  return (
    <Button className="mr-auto" onClick={change} ref={ref as Ref<HTMLButtonElement>} size="sm">
      {isPlaying ? <StopIcon weight="fill" /> : <PlayIcon weight="fill" />}
      {isPlaying ? 'Stop' : 'Play'}
    </Button>
  );
}

function CardContent({ element, link: { url, title, src }, isVideo, openRef }: CardContentProps) {
  const board = useBoard();
  const isInTalk = useIsInTalk();

  const copy = () =>
    navigator.clipboard.writeText(url).then(
      () => toast('Link copied'),
      () => toast('The link could not be copied'),
    );
  const edit = () => {
    Transforms.addSelectionWithTemporaryElements(board, [element]);
    showLinkField(element.id, isVideo);
  };
  const remove = () => {
    closeLink();
    if (isVideo) removeVideo(board, element);
    else setLink(board, element, null);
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
        {isVideo ? (
          <PlayButton element={element} ref={openRef} />
        ) : (
          <Button asChild className="mr-auto" size="sm">
            <a href={url} onClick={closeLink} ref={openRef as Ref<HTMLAnchorElement>} rel="noopener" target="_blank">
              <ArrowSquareOutIcon />
              Open
            </a>
          </Button>
        )}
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
  const { openId, view, isPeek, isVideo } = useLinkStore();
  const openRef = useRef<HTMLElement>(null);
  const clearOfPlayer = useClearOfPlayer();
  const element = openId ? getElementById(board, openId) : undefined;
  const isCard = view === 'card';
  const video = element && isCard && isVideo ? getVideo(element) : undefined;
  const saved = element && isCard && !isVideo ? getLink(element, board) : undefined;
  const link = video ? { url: getVideoAddress(video), title: video.title } : saved;
  const isGone = openId !== null && (!element || (isCard && !link));
  const part = isVideo ? '[data-video]' : '[data-link]';

  useEffect(() => {
    if (isGone) closeLink();
  }, [isGone]);

  const anchor = useMemo(
    () => ({
      current: {
        getBoundingClientRect: () => {
          const owner = openId ? getElementById(board, openId) : undefined;
          const group = owner && PlaitElement.hasMounted(owner) ? PlaitElement.getElementG(owner) : undefined;
          return (group?.querySelector(part) ?? group)?.getBoundingClientRect() ?? new DOMRect();
        },
      },
    }),
    [board, openId, part],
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
        onPointerDownOutside={(event) => (findLinkedId(event.target) ?? findVideoId(event.target)) && event.preventDefault()}
        onPointerEnter={peek.stay}
        onPointerLeave={peek.leave}
        ref={clearOfPlayer}
        side="bottom"
        updatePositionStrategy="always"
      >
        {element && link && <CardContent element={element} isVideo={isVideo} link={link} openRef={openRef} />}
      </PopoverContent>
    </Popover>
  );
}

export function LinkCard() {
  const board = useBoard();
  const { board: mountedBoard } = useBoardState();
  return mountedBoard === board ? <BoardLinkCard /> : null;
}
