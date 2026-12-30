'use client';

import { useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { useBoard } from '@plait-board/react-board';
import { PlaitBoard, PlaitElement, RectangleClient, getElementById } from '@plait/core';
import { MindElement, getImageForeignRectangle, type ImageData, type PlaitMindBoard } from '@plait/mind';
import { StopIcon } from '@phosphor-icons/react';
import { getVideo } from '@thinkix/plait-utils';
import type { Video } from '@thinkix/shared';
import { Button, HintButton, cn } from '@thinkix/ui';
import { useBoardLayer } from '@/features/board/hooks/use-board-layer';
import { useBoardState } from '@/features/board/hooks/use-board-state';
import { centerCamera, glideTo } from '@/features/board/utils/camera';
import { useCommentStore } from '@/features/comments';
import { useIsFrameListOpen } from '@/features/frames/list/frame-list-store';
import { useIsInTalk, useShownFrameId } from '@/features/present/present-store';
import { useSurroundStore } from '@/features/present/surround-store';
import { DEFAULT_TOOL } from '@/shared/constants';
import { setPlayer, stopVideo, useVideoStore } from './video-store';

const MOVE_END_MS = 200;

const toLayerX = (x: number) => `calc((${x}px - var(--left)) * var(--zoom))`;
const toLayerY = (y: number) => `calc((${y}px - var(--top)) * var(--zoom))`;
const toLayerSize = (size: number) => `calc(${size}px * var(--zoom))`;

function getPlayerAddress({ id, start }: Video): string {
  const options = new URLSearchParams({ autoplay: '1', playsinline: '1', ...(start && { start: `${start}` }) });
  return `https://www.youtube-nocookie.com/embed/${id}?${options}`;
}

function getPictureRectangle(board: PlaitBoard, element: PlaitElement): RectangleClient {
  return MindElement.isMindElement(board, element)
    ? getImageForeignRectangle(board as PlaitMindBoard, element as MindElement<ImageData>)
    : RectangleClient.getRectangleByPoints(element.points!);
}

function useIsBoardMoving(board: PlaitBoard): boolean {
  const [isMoving, setIsMoving] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    const container = PlaitBoard.getViewportContainer(board);
    const watch = new AbortController();
    const { signal } = watch;
    const rest = () => setIsMoving(false);
    const move = () => {
      setIsMoving(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(rest, MOVE_END_MS);
    };
    container.addEventListener('scroll', move, { passive: true, signal });
    container.addEventListener('wheel', move, { passive: true, signal });
    container.addEventListener('pointerdown', () => setIsMoving(true), { signal });
    window.addEventListener('pointerup', rest, { signal });
    window.addEventListener('pointercancel', rest, { signal });
    return () => {
      watch.abort();
      clearTimeout(timer.current);
    };
  }, [board]);

  return isMoving;
}

const isAway = (player: DOMRect, picture: DOMRect) =>
  Math.abs(player.bottom - picture.bottom) > 2 || Math.abs(player.x + player.width / 2 - picture.x - picture.width / 2) > 2;

function useStripWhenAway(element: PlaitElement): void {
  const nextFrame = useRef(0);

  useEffect(() => {
    const picture = PlaitElement.getElementG(element).querySelector('[data-video]');
    const compare = () => {
      const { player } = useVideoStore.getState();
      if (player && picture) player.toggleAttribute('data-away', isAway(player.getBoundingClientRect(), picture.getBoundingClientRect()));
      nextFrame.current = requestAnimationFrame(compare);
    };
    compare();
    return () => cancelAnimationFrame(nextFrame.current);
  }, [element]);
}

function useKeyboardOnBoard(iframe: RefObject<HTMLIFrameElement | null>): void {
  useEffect(() => {
    const watch = new AbortController();
    const { signal } = watch;
    const takeBack = () => {
      if (document.activeElement === iframe.current && !useVideoStore.getState().isInside) iframe.current?.blur();
    };
    // The browser moves the focus only after this event.
    window.addEventListener('blur', () => setTimeout(takeBack), { signal });
    window.addEventListener('focus', () => useVideoStore.setState({ isInside: false }), { signal });
    return () => watch.abort();
  }, [iframe]);
}

function useFramePlace(): CSSProperties | undefined {
  const shown = useSurroundStore((store) => store.hole);
  if (!shown) return undefined;
  const { x, y, width, height } = shown;
  return {
    '--frame-left': toLayerX(x),
    '--frame-top': toLayerY(y),
    '--frame-width': toLayerSize(width),
    '--frame-height': toLayerSize(height),
  } as CSSProperties;
}

function Player({ element, video }: { element: PlaitElement; video: Video }) {
  const board = useBoard();
  const { state } = useBoardState();
  const isMoving = useIsBoardMoving(board);
  const isInTalk = useIsInTalk();
  const isFrameListOpen = useIsFrameListOpen();
  const isCommenting = useCommentStore((store) => store.isCommenting);
  const iframe = useRef<HTMLIFrameElement>(null);
  const [address] = useState(() => getPlayerAddress(video));
  const framePlace = useFramePlace();
  const talkPlace = framePlace ? 'frame' : 'board';
  const { x, y, width, height } = getPictureRectangle(board, element);
  const title = video.title ?? 'YouTube video';
  useKeyboardOnBoard(iframe);
  useStripWhenAway(element);

  const showPicture = () => {
    const size = PlaitBoard.getBoardContainer(board).getBoundingClientRect();
    glideTo(board, centerCamera([x + width / 2, y + height / 2], size, board.viewport.zoom));
  };

  const place = {
    '--picture-center': toLayerX(x + width / 2),
    '--picture-bottom': toLayerY(y + height),
    '--picture-width': toLayerSize(width),
    ...framePlace,
  } as CSSProperties;

  return (
    <div
      aria-label="Video player"
      className={cn(
        'ph-no-capture video-player pointer-events-auto group/player overflow-hidden rounded-lg bg-card text-card-foreground',
        !isInTalk && isFrameListOpen && '[--edge-left:16rem] @max-2xl:[--edge-left:1rem] @max-2xl:[--edge-bottom:calc(var(--shown-height)*.45)]',
        !isInTalk && isCommenting && '[--edge-right:20rem] @max-2xl:[--edge-right:1rem] @max-2xl:[--edge-bottom:calc(var(--shown-height)*.45)]',
      )}
      data-in={isInTalk ? talkPlace : undefined}
      onPointerDown={(event) => event.stopPropagation()}
      ref={setPlayer}
      role="region"
      style={place}
    >
      {!isInTalk && (
        <div className="hidden h-9 items-center group-data-away/player:flex gap-1 pr-0.5 pl-1">
          <Button className="min-w-0 flex-1 justify-start" onClick={showPicture} size="sm" title="Show it on the board" variant="ghost">
            <span className="truncate">{title}</span>
          </Button>
          <HintButton label="Stop" onClick={stopVideo}>
            <StopIcon className="size-4.5" weight="fill" />
          </HintButton>
        </div>
      )}
      <iframe
        allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
        allowFullScreen
        className="block w-full"
        ref={iframe}
        referrerPolicy="strict-origin-when-cross-origin"
        src={address}
        style={{ pointerEvents: isMoving || state.activeTool !== DEFAULT_TOOL ? 'none' : undefined }}
        title={title}
      />
    </div>
  );
}

function BoardVideoPlayer() {
  const board = useBoard();
  const layer = useBoardLayer(board, 'z-[35]');
  const playing = useVideoStore((store) => store.playing);
  const frameId = useShownFrameId();
  const element = playing ? getElementById(board, playing.elementId) : undefined;
  const video = element && PlaitElement.hasMounted(element) ? getVideo(element) : undefined;
  const isGone = playing !== null && video?.id !== playing.videoId;

  useEffect(() => {
    if (isGone) stopVideo();
  }, [isGone]);
  useEffect(() => stopVideo, [board, frameId]);

  return createPortal(
    <div className="absolute top-0 left-0 h-(--height) w-(--width)">
      {element && video && !isGone && <Player element={element} key={element.id} video={video} />}
    </div>,
    layer,
  );
}

export function VideoPlayer() {
  const board = useBoard();
  const { board: mountedBoard } = useBoardState();
  return mountedBoard === board ? <BoardVideoPlayer /> : null;
}
