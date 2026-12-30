'use client';

import { useEffect, useEffectEvent, useState } from 'react';
import { createPortal } from 'react-dom';
import { useBoard } from '@plait-board/react-board';
import {
  BoardTransforms,
  MAX_ZOOM,
  MIN_ZOOM,
  PlaitBoard,
  PlaitPointerType,
  getViewBox,
  type Point,
} from '@plait/core';
import { centerCamera, glideTo } from '@/features/board/utils/camera';
import { observeBoardGeometry, useOptionalSyncBus } from '@thinkix/collaboration';
import type { CommentPlace, CommentThread } from '@thinkix/collaboration/comments';
import { cn } from '@thinkix/ui';
import { useAgentStore } from '@/features/agent/agent-store';
import { usesTouch } from '@/features/agent/components/uses-touch';
import { useBoardState } from '@/features/board/hooks/use-board-state';
import type { BoardComments as Comments } from '../board-comments';
import { useCommentMemory } from '../comment-memory';
import { NEW_COMMENT, isCommentOpen, useCommentStore } from '../comment-store';
import { canScrollTo, groupByDistance, toPlace, toPoint } from '../place';
import { getNewestTime } from '../unread';
import { useCommentMode } from '../use-comment-mode';
import { CommentComposer } from './CommentComposer';
import { CommentPanel } from './CommentPanel';
import { CommentPin, CommentPinGroup } from './CommentPin';
import { CommentThreadCard } from './CommentThreadCard';

const COMMENT_POINTER = 'board-comment';
const MAX_CLICK_MOVE = 5;
const SAVE_PINS_MS = 300;
const GROUP_REACH = 34;
const READABLE_ZOOM = { min: 0.75, max: 1.5 };

function createPinLayer() {
  const layer = document.createElement('div');
  layer.className = 'pointer-events-none relative z-30 h-0';
  return layer;
}

function usePinLayer(board: PlaitBoard) {
  const [layer] = useState(createPinLayer);

  useEffect(() => {
    const followViewBox = () => {
      const { x, y, width, height } = getViewBox(board);
      const { zoom } = board.viewport;
      layer.style.setProperty('--left', `${x}px`);
      layer.style.setProperty('--top', `${y}px`);
      layer.style.setProperty('--zoom', `${zoom}`);
      layer.style.setProperty('--width', `${width * zoom}px`);
      layer.style.setProperty('--height', `${height * zoom}px`);
    };
    PlaitBoard.getViewportContainer(board).prepend(layer);
    followViewBox();
    const stopObserving = observeBoardGeometry(board, followViewBox);
    return () => {
      stopObserving();
      layer.remove();
    };
  }, [board, layer]);

  return layer;
}

function useCommentPlacing(board: PlaitBoard, canPlace: boolean, isPlacing: boolean) {
  useEffect(() => {
    if (!isPlacing) return;
    BoardTransforms.updatePointerType(board, COMMENT_POINTER);
    // Plait listens for Space only while `selection` is set.
    board.selection ??= { anchor: [0, 0], focus: [0, 0] };
    return () => {
      if (board.pointer === COMMENT_POINTER) BoardTransforms.updatePointerType(board, PlaitPointerType.selection);
    };
  }, [board, isPlacing]);

  useEffect(() => {
    if (!canPlace || !isPlacing) return;
    const container = PlaitBoard.getViewportContainer(board);
    let pressed: Point | null = null;

    const handlePointerDown = ({ clientX, clientY }: PointerEvent) => {
      const isClosingComment = isCommentOpen(useCommentStore.getState());
      const isPanning = PlaitBoard.getBoardContainer(board).classList.contains('viewport-moving');
      pressed = isClosingComment || isPanning ? null : [clientX, clientY];
    };
    const handleClick = ({ target, clientX, clientY }: MouseEvent) => {
      if (!pressed || (target instanceof Element && target.closest('button'))) return;
      const [x, y] = pressed;
      if (Math.hypot(clientX - x, clientY - y) > MAX_CLICK_MOVE) return;
      useCommentStore.getState().startCommenting(toPlace(board, clientX, clientY));
    };
    const ignoreDoubleClick = (event: MouseEvent) => event.stopPropagation();

    container.addEventListener('pointerdown', handlePointerDown, true);
    container.addEventListener('click', handleClick);
    container.addEventListener('dblclick', ignoreDoubleClick, true);
    return () => {
      container.removeEventListener('pointerdown', handlePointerDown, true);
      container.removeEventListener('click', handleClick);
      container.removeEventListener('dblclick', ignoreDoubleClick, true);
    };
  }, [board, canPlace, isPlacing]);
}

function useSavedPins(board: PlaitBoard, comments: Comments | null) {
  const syncBus = useOptionalSyncBus()?.syncBus;

  const savePins = useEffectEvent(() => {
    for (const { id, place } of comments?.threads ?? []) {
      const [x, y] = toPoint(board, place);
      if (Math.hypot(x - place.x, y - place.y) >= 1) comments?.movePin(id, x, y);
    }
  });

  useEffect(() => {
    if (!syncBus) return;
    let timer: ReturnType<typeof setTimeout>;
    let { children } = board;
    const stopListening = syncBus.subscribeToLocalChanges(() => {
      if (board.children === children) return;
      children = board.children;
      clearTimeout(timer);
      timer = setTimeout(() => savePins(), SAVE_PINS_MS);
    });
    return () => {
      clearTimeout(timer);
      stopListening();
    };
  }, [board, syncBus]);
}

function useSeenComments() {
  const { source, isCommenting, openedId } = useCommentStore();
  const { seenAt } = useCommentMemory();

  useEffect(() => {
    if (!source) return;
    const { boardId, comments } = source;
    const lastSeen = seenAt[boardId] ?? 0;
    const unopened = comments.threads.filter(({ id }) => id !== openedId);
    const isAllShown = isCommenting || getNewestTime(unopened, comments) <= lastSeen;
    const newest = getNewestTime(comments.threads, comments);
    if (isAllShown && newest > lastSeen) {
      useCommentMemory.setState({ seenAt: { ...seenAt, [boardId]: newest } });
    }
  }, [source, isCommenting, openedId, seenAt]);
}

function CommentLayer({ isShown }: { isShown: boolean }) {
  const board = useBoard();
  const isAgentOpen = useAgentStore((state) => state.isOpen);
  const isTouch = usesTouch();
  const { isCommenting, isPlacing, start } = useCommentMode();
  const { source, newPlace, openedId, drafts, open, close, setDraft, stopCommenting } = useCommentStore();
  const hasOpenComment = useCommentStore(isCommentOpen);
  const comments = source?.comments ?? null;
  const layer = usePinLayer(board);
  const [area, setArea] = useState<HTMLElement | null>(null);

  useCommentPlacing(board, comments !== null, isPlacing);
  useSavedPins(board, comments);
  useSeenComments();

  useEffect(() => {
    if (isAgentOpen) stopCommenting();
  }, [isAgentOpen, stopCommenting]);

  useEffect(
    () => () => useCommentStore.setState({ isCommenting: false, openedId: null, newPlace: null, drafts: {} }),
    [],
  );

  const sendNewComment = (place: CommentPlace, text: string) => {
    if (!comments) return;
    setDraft(NEW_COMMENT);
    stopCommenting();
    open(comments.createThread(place, text));
  };

  const centerOn = (point: Point, zoom: number) =>
    centerCamera(point, (area ?? PlaitBoard.getBoardContainer(board)).getBoundingClientRect(), zoom);

  const showNewPlace = useEffectEvent((place: CommentPlace) => {
    const camera = centerOn(toPoint(board, place), board.viewport.zoom);
    if (canScrollTo(board, camera)) glideTo(board, camera);
  });

  useEffect(() => {
    if (isTouch && newPlace) showNewPlace(newPlace);
  }, [isTouch, newPlace]);

  const showThread = (thread: CommentThread) => {
    open(thread.id);
    const point = toPoint(board, thread.place);
    let camera = centerOn(point, Math.min(Math.max(board.viewport.zoom, READABLE_ZOOM.min), READABLE_ZOOM.max));
    while (!canScrollTo(board, camera) && camera.zoom > MIN_ZOOM) {
      camera = centerOn(point, Math.max(camera.zoom / 2, MIN_ZOOM));
    }
    glideTo(board, camera);
  };

  const separate = (pins: { point: Point }[]) => {
    const [first] = pins.map(({ point }) => point);
    const spread = Math.max(...pins.map(({ point: [x, y] }) => Math.hypot(x - first[0], y - first[1])));
    const zoom = Math.min((GROUP_REACH * 2) / spread, MAX_ZOOM);
    const camera = centerOn(first, zoom);
    if (spread * zoom >= GROUP_REACH && canScrollTo(board, camera)) glideTo(board, camera);
    else start();
  };

  const shownThreads = (comments?.threads ?? []).filter(({ id, isResolved }) => id === openedId || !isResolved);
  const pins = isShown ? shownThreads.map((thread) => ({ thread, point: toPoint(board, thread.place) })) : [];
  const groups = [
    ...groupByDistance(pins.filter(({ thread }) => thread.id !== openedId), GROUP_REACH / board.viewport.zoom),
    ...pins.filter(({ thread }) => thread.id === openedId).map((pin) => [pin]),
  ];

  return (
    <>
      <div
        className={cn('pointer-events-none absolute inset-0', isCommenting && 'right-76 @max-5xl:right-0', isTouch && 'bottom-1/2')}
        ref={setArea}
      />
      {comments &&
        createPortal(
          <div className="absolute top-0 left-0 h-(--height) w-(--width) overflow-clip">
            {groups.map((group) => {
              const [{ thread, point }] = group;
              if (group.length > 1) {
                return (
                  <CommentPinGroup count={group.length} key={thread.id} onClick={() => separate(group)} point={point} />
                );
              }
              return (
                <CommentPin
                  area={area}
                  author={thread.comments[0]}
                  isOpen={thread.id === openedId}
                  isResolved={thread.isResolved}
                  key={thread.id}
                  label={`Comment from ${thread.comments[0].authorName}`}
                  onEscape={stopCommenting}
                  onOpenChange={(isOpen) => {
                    if (!isOpen) close();
                    else if (isTouch) showThread(thread);
                    else open(thread.id);
                  }}
                  point={point}
                >
                  <CommentThreadCard comments={comments} thread={thread} />
                </CommentPin>
              );
            })}
            {isCommenting && newPlace && (
              <CommentPin
                area={area}
                author={{ authorId: comments.user.id, authorName: comments.user.name, isAssistant: false }}
                isOpen={openedId === NEW_COMMENT}
                label="New comment"
                onEscape={stopCommenting}
                onOpenChange={(isOpen) => (isOpen ? open(NEW_COMMENT) : close())}
                point={toPoint(board, newPlace)}
              >
                <div className="p-2 pl-3">
                  <CommentComposer
                    autoFocus
                    label="Add a comment"
                    onSend={(text) => sendNewComment(newPlace, text)}
                    onTextChange={(text) => setDraft(NEW_COMMENT, text)}
                    text={drafts[NEW_COMMENT] ?? ''}
                  />
                </div>
              </CommentPin>
            )}
          </div>,
          layer,
        )}
      {isCommenting && (
        <CommentPanel
          comments={comments}
          isCommentOpen={hasOpenComment}
          onClose={stopCommenting}
          onSelect={showThread}
        />
      )}
    </>
  );
}

export function BoardComments({ isShown }: { isShown: boolean }) {
  const board = useBoard();
  const { board: mountedBoard } = useBoardState();
  return mountedBoard === board ? <CommentLayer isShown={isShown} /> : null;
}
