'use client';

import { useEffect, useEffectEvent, useState } from 'react';
import { createPortal } from 'react-dom';
import { useBoard } from '@plait-board/react-board';
import { BoardTransforms, PlaitBoard, getViewBox } from '@plait/core';
import { observeBoardGeometry, useOptionalYjsCollaboration } from '@thinkix/collaboration';
import type { CommentPlace, CommentThread } from '@thinkix/collaboration/comments';
import { useBoardState } from '@/features/board/hooks/use-board-state';
import { DEFAULT_TOOL } from '@/shared/constants';
import { NEW_COMMENT, useCommentStore } from '../comment-store';
import { toPlace, toPoint } from '../place';
import { CommentComposer } from './CommentComposer';
import { CommentPanel, type CommentFilter } from './CommentPanel';
import { CommentPin } from './CommentPin';
import { CommentThreadCard, type CommentDrafts } from './CommentThreadCard';

function createPinLayer() {
  const layer = document.createElement('div');
  // Plait's own overlay needs the scroll area unpositioned, so only a box in its flow scrolls with it.
  layer.className = 'pointer-events-none relative z-30 h-0';
  return layer;
}

/** Sits inside the board's scroll area, so pins pan with the drawing without waiting for a render. */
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

function CommentLayer({ onShare }: { onShare?: () => void }) {
  const board = useBoard();
  const { state, setActiveTool } = useBoardState();
  const { user } = useOptionalYjsCollaboration() ?? {};
  const { room, newPlace, openedId, startComment } = useCommentStore();
  const comments = room?.comments ?? null;
  const layer = usePinLayer(board);
  const [drafts, setDrafts] = useState<CommentDrafts>({});
  const [filter, setFilter] = useState<CommentFilter>('open');
  const isCommenting = state.activeTool === 'comment';
  const canComment = isCommenting && comments !== null;

  const closeComments = () => setActiveTool(DEFAULT_TOOL);
  const setOpenedId = (id: string | null) => useCommentStore.setState({ openedId: id });

  const closeNewComment = () => {
    const isUnsent = Boolean(drafts[NEW_COMMENT]?.trim());
    useCommentStore.setState({ openedId: null, newPlace: isUnsent ? newPlace : null });
  };

  const handleToolChange = useEffectEvent(() => {
    if (!isCommenting) closeNewComment();
    else if (newPlace) startComment(newPlace);
  });

  useEffect(() => handleToolChange(), [isCommenting]);
  useEffect(() => () => useCommentStore.setState({ openedId: null, newPlace: null }), []);

  useEffect(() => {
    if (!canComment) return;
    const container = PlaitBoard.getViewportContainer(board);
    let wasOpen = false;

    const handlePointerDown = () => {
      wasOpen = useCommentStore.getState().openedId !== null;
    };
    const handleClick = ({ target, clientX, clientY }: MouseEvent) => {
      const isPin = target instanceof Element && target.closest('button');
      if (!isPin && !wasOpen) startComment(toPlace(board, clientX, clientY));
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
  }, [board, canComment, startComment]);

  const changeDraft = (id: string, text?: string) => setDrafts((current) => ({ ...current, [id]: text }));

  const sendNewComment = (place: CommentPlace, text: string) => {
    if (!comments) return;
    changeDraft(NEW_COMMENT);
    useCommentStore.setState({ openedId: comments.createThread(place, text), newPlace: null });
  };

  const showThread = (thread: CommentThread) => {
    const [x, y] = toPoint(board, thread.place);
    const { width, height } = PlaitBoard.getBoardContainer(board).getBoundingClientRect();
    const { zoom } = board.viewport;
    BoardTransforms.updateViewport(board, [x - width / zoom / 2, y - height / zoom / 2]);
    setOpenedId(thread.id);
  };

  const isShowingResolved = isCommenting && filter === 'resolved';
  const pinnedThreads = (comments?.threads ?? []).filter(
    ({ id, isResolved }) => isResolved === isShowingResolved || id === openedId,
  );

  return (
    <>
      {comments &&
        createPortal(
          <div className="absolute top-0 left-0 h-(--height) w-(--width) overflow-clip">
            {pinnedThreads.map((thread) => (
              <CommentPin
                author={thread.comments[0]}
                isOpen={thread.id === openedId}
                isResolved={thread.isResolved}
                key={thread.id}
                label={`Comment from ${thread.comments[0].authorName}`}
                onEscape={closeComments}
                onOpenChange={(isOpen) => setOpenedId(isOpen ? thread.id : null)}
                point={toPoint(board, thread.place)}
              >
                <CommentThreadCard
                  comments={comments}
                  drafts={drafts}
                  onClose={() => setOpenedId(null)}
                  onDraftChange={changeDraft}
                  thread={thread}
                />
              </CommentPin>
            ))}
            {isCommenting && newPlace && user && (
              <CommentPin
                author={{ authorId: user.id, authorName: user.name, isAssistant: false }}
                isOpen={openedId === NEW_COMMENT}
                label="New comment"
                onEscape={closeComments}
                onOpenChange={(isOpen) => (isOpen ? setOpenedId(NEW_COMMENT) : closeNewComment())}
                point={toPoint(board, newPlace)}
              >
                <div className="p-2 pl-3">
                  <CommentComposer
                    autoFocus
                    label="Add a comment"
                    onSend={(text) => sendNewComment(newPlace, text)}
                    onTextChange={(text) => changeDraft(NEW_COMMENT, text)}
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
          filter={filter}
          onClose={closeComments}
          onFilterChange={setFilter}
          onSelect={showThread}
          onShare={onShare}
        />
      )}
    </>
  );
}

/** `onShare` is missing once the board is shared. */
export function BoardComments({ onShare }: { onShare?: () => void }) {
  const board = useBoard();
  const { board: mountedBoard } = useBoardState();
  return mountedBoard === board ? <CommentLayer onShare={onShare} /> : null;
}
