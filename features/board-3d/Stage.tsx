import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { ArrowsInIcon, StackIcon } from '@phosphor-icons/react';
import { useBoard } from '@plait-board/react-board';
import { PlaitBoard, getSelectedElements } from '@plait/core';
import { Badge, Button, Kbd, cn } from '@thinkix/ui';
import { toBoardPoint } from '@thinkix/plait-utils';
import { getTextString } from '@/features/board/plugins/add-text-renderer';
import { useWindowKeys } from '@/features/board/hooks/use-window-keys';
import { moveTo, releaseCamera, type Camera } from '@/features/board/utils/camera';
import { isShortcut, keepsItsKeys } from '@/features/board/utils/keyboard';
import { Fade } from '@/features/present/Fade';
import { BarButton, StageBar } from '@/features/present/StageBar';
import { enterTalk, rememberFocus, restoreFocus, useIsInTalk } from '@/features/present/present-store';
import { usePresentAction } from '@/features/present/use-present-action';
import { COMMAND_KEYS, THEME } from '@/shared/constants';
import posthog from 'posthog-js';
import { Scene, type SceneHandle } from './Scene';
import { closeBoard3D, failBoard3D, useBoard3DStore } from './board-3d-store';
import { useFloors } from './use-floors';
import { FIELD_OF_VIEW } from './views';

const STEP = 80;
const STEPS: Record<string, [number, number]> = {
  ArrowLeft: [STEP, 0],
  ArrowRight: [-STEP, 0],
  ArrowUp: [0, STEP],
  ArrowDown: [0, -STEP],
};

function readFlatCamera(board: PlaitBoard): Camera {
  const { left, top } = PlaitBoard.getBoardContainer(board).getBoundingClientRect();
  return { origination: toBoardPoint(board, left, top), zoom: board.viewport.zoom };
}

function getView(board: PlaitBoard, { origination: [x, y], zoom }: Camera) {
  const { width, height } = PlaitBoard.getBoardContainer(board).getBoundingClientRect();
  return { x, y, width: width / zoom, height: height / zoom };
}

const lookFailed = () => failBoard3D('3D view stopped', 'You are back on the flat board. Nothing on it changed.');

export function Stage() {
  const board = useBoard();
  const { isOpen, angle } = useBoard3DStore();
  const isInTalk = useIsInTalk();
  const present = usePresentAction();

  const [home, setHome] = useState(() => readFlatCamera(board));
  const [view] = useState(() => getView(board, home));
  const { floors, bridges } = useFloors(board, view);
  const [isStacked, setIsStacked] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);

  const scene = useRef<SceneHandle>(null);
  const stage = useRef<HTMLElement>(null);
  const [labels] = useState(() => new Map<string, HTMLElement>());
  const visit = useRef({ selectedIds: [] as string[], startedAt: 0, usedStack: false });

  const frameCount = floors.length - 1;
  const canStack = frameCount > 1;

  const open = () => {
    if (isOpen || !stage.current) return;
    setHome(readFlatCamera(board));
    visit.current = {
      selectedIds: getSelectedElements(board).map(({ id }) => id),
      startedAt: performance.now(),
      usedStack: false,
    };
    rememberFocus(board);
    useBoard3DStore.setState({ isOpen: true });
  };

  // A talk that starts now remembers this focus, so give it back first.
  useLayoutEffect(() => {
    if (!isOpen) return;
    const held = enterTalk(board);
    const container = PlaitBoard.getBoardContainer(board);
    container.inert = true;
    stage.current?.focus({ preventScroll: true });
    return () => {
      container.inert = false;
      releaseCamera(board, held);
      restoreFocus(board);
      const { startedAt, usedStack } = visit.current;
      const seconds = Math.round((performance.now() - startedAt) / 1000);
      posthog.capture('board_3d_closed', { seconds, used_stack: usedStack });
    };
  }, [board, isOpen]);

  useLayoutEffect(() => {
    if (isInTalk) closeBoard3D();
  }, [isInTalk]);

  const leave = async () => {
    if (isLeaving || !scene.current) return;
    setIsLeaving(true);
    const landing = await scene.current.leave(visit.current.selectedIds);
    if (landing.hasMoved) moveTo(board, landing.camera);
    useBoard3DStore.setState({ angle: landing.angle });
    closeBoard3D();
  };

  const toggleStack = () => {
    visit.current.usedStack = true;
    scene.current?.stack(!isStacked);
    setIsStacked(!isStacked);
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.isComposing || keepsItsKeys(event.target)) return;
    const isOnButton = event.target instanceof Element && event.target.closest('button') !== null;
    if (event.key === 'Tab' || (isOnButton && (event.key === 'Enter' || event.key === ' '))) return;

    event.stopImmediatePropagation();
    if (isShortcut(COMMAND_KEYS.present, event)) {
      event.preventDefault();
      closeBoard3D();
      requestAnimationFrame(present.run);
      return;
    }
    if (isShortcut('mod+a', event)) event.preventDefault();
    if (event.metaKey || event.ctrlKey || event.altKey) return;

    const step = STEPS[event.key];
    if (step) {
      event.preventDefault();
      if (!isLeaving) scene.current?.move(...step);
      return;
    }
    if (event.repeat) return;
    if (event.key === 'Escape' || isShortcut(COMMAND_KEYS.view3d, event)) void leave();
    else if (isShortcut('f', event) && !isLeaving) scene.current?.fit();
  };
  useWindowKeys(handleKeyDown, { isOff: !isOpen, capture: true });

  const watchContext = useEffectEvent((canvas: HTMLCanvasElement) => {
    canvas.addEventListener('webglcontextlost', lookFailed);
    return () => canvas.removeEventListener('webglcontextlost', lookFailed);
  });
  useEffect(() => {
    const canvas = stage.current?.querySelector('canvas');
    return canvas ? watchContext(canvas) : undefined;
  }, []);

  const keepLabel = (id: string) => (label: HTMLElement | null) => {
    if (label) labels.set(id, label);
    return () => void labels.delete(id);
  };

  return (
    <>
      <section
        aria-label="3D view"
        className={cn('absolute inset-0 z-40 touch-none overflow-hidden outline-none select-none', !isOpen && 'invisible')}
        data-board-3d
        onContextMenu={(event) => event.preventDefault()}
        ref={stage}
        tabIndex={-1}
      >
        <Canvas camera={{ fov: FIELD_OF_VIEW }} dpr={[1, 2]} flat frameloop="demand" linear>
          <Scene
            angle={angle}
            board={board}
            bridges={bridges}
            floors={floors}
            home={home}
            isOpen={isOpen}
            isStacked={isStacked && canStack}
            labels={labels}
            onFail={lookFailed}
            onReady={open}
            ref={scene}
          />
        </Canvas>
        <div className={cn('pointer-events-none transition-opacity duration-200', isLeaving && 'opacity-0')}>
          {floors.map(
            ({ id, frame }, index) =>
              frame && (
                <p className="absolute top-0 left-0 flex max-w-48 gap-1.5 rounded-md bg-card px-2 py-0.5 text-sm font-medium shadow-float" key={id} ref={keepLabel(id)}>
                  <span className="shrink-0 text-muted-foreground tabular-nums">{index}</span>
                  <span className="truncate">{frame.name}</span>
                </p>
              ),
          )}
          {bridges.map(({ arrow }) => {
            const text = arrow.texts.map((part) => getTextString(part.text)).join(' ').trim();
            return (
              text && (
                <p className="absolute top-0 left-0 max-w-48 truncate rounded-md bg-card px-2 py-0.5 text-sm" key={arrow.id} ref={keepLabel(arrow.id)}>
                  {text}
                </p>
              )
            );
          })}
        </div>
      </section>
      <Fade isShown={isOpen && !isLeaving}>
        <StageBar label="3D view controls" testId="board-3d-bar">
          <Badge className="mx-1.5">Experimental</Badge>
          {canStack && (
            <BarButton isActive={isStacked} label="Stack" onClick={toggleStack}>
              <StackIcon />
            </BarButton>
          )}
          <BarButton label="Fit" onClick={() => scene.current?.fit()} shortcut="F">
            <ArrowsInIcon />
          </BarButton>
          <div className={THEME.toolbar.separator} />
          <Button className="h-9 gap-2 px-3 max-sm:h-10 pointer-coarse:h-11" onClick={() => void leave()} variant="ghost">
            Back to flat
            <Kbd keys={COMMAND_KEYS.view3d} />
          </Button>
        </StageBar>
      </Fade>
    </>
  );
}
