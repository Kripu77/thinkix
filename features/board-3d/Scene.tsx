import { useCallback, useEffect, useEffectEvent, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type Ref } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { MAX_ZOOM, MIN_ZOOM, RectangleClient, getRectangleByElements, type PlaitBoard } from '@plait/core';
import type { PlaitGeometry } from '@plait/draw';
import { getBackground } from '@thinkix/file-utils';
import { getFrameRect } from '@thinkix/plait-utils';
import { getBoardThemeMode } from '@thinkix/shared';
import { Color, MOUSE, MathUtils, Matrix4, TOUCH, Vector3, type Group, type PerspectiveCamera } from 'three';
import { MapControls } from 'three/addons/controls/MapControls.js';
import { centerCamera, mix, prefersStill, type Camera } from '@/features/board/utils/camera';
import { Bridge, getBridgePath } from './Bridge';
import { FrameShadow } from './FrameShadow';
import { Sheet } from './Sheet';
import type { Bridge as BridgeData, Floor } from './floors';
import { findAnchor, type Anchor, type OnScreen } from './find-anchor';
import { getCorners, getSpread, getStack, mixOffsets, type Offsets } from './layout';
import { createPainter } from './painter';
import { getSharpArea } from './sharp-area';
import { getBlockHeight, resolveColor } from './solids';
import { useProgress } from './use-progress';
import { getDistance, getFittedView, getFlatView, getZoomAt, landOn, mixViews, toDirection, type Angle, type View } from './views';
import { slideWithTrackpad } from './wheel';

const TILT_MS = 600;
const VISIT_MS = 450;
const REST_MS = 150;
const MAX_POLAR = 1.1;
const DESK_TONE = 0.08;
const MIN_RISE = 0.001;
const START_SCALE: [number, number, number] = [1, -1, MIN_RISE];
const MID_GREY = new Color(0.5, 0.5, 0.5);
const PULL_BACK = 1.15;
const FARTHEST = 3;
const BLOCK_SHARE = 0.4;
const LABEL_GAP = 8;

interface Flight {
  from: View;
  to: View;
  rise: [number, number];
  start: number | null;
  duration: number;
  onEnd?: () => void;
}

export interface Landing {
  camera: Camera;
  hasMoved: boolean;
  angle: Angle;
}

export interface SceneHandle {
  fit: () => void;
  move: (x: number, y: number) => void;
  stack: (isOn: boolean) => void;
  leave: (selectedIds: string[]) => Promise<Landing>;
}

interface SceneProps {
  board: PlaitBoard;
  floors: Floor[];
  bridges: BridgeData[];
  isStacked: boolean;
  home: Camera;
  angle: Angle;
  isOpen: boolean;
  labels: ReadonlyMap<string, HTMLElement>;
  onReady: () => void;
  onFail: () => void;
  ref: Ref<SceneHandle>;
}

export function Scene({ board, floors, bridges, isStacked, home, angle, isOpen, labels, onReady, onFail, ref }: SceneProps) {
  const { gl, invalidate, size } = useThree();
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  const theme = getBoardThemeMode(board.theme);
  const [background] = useState(() => new Color());
  const paper = useMemo(() => {
    const { color } = getBackground(board);
    return resolveColor(color, color);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [board, theme]);

  const rig = useRef<Group>(null);
  const sheets = useRef(new Map<string, Group>());
  const flight = useRef<Flight | null>(null);
  const hasMoved = useRef(false);
  const lastLens = useRef(new Matrix4());
  const rest = useRef<ReturnType<typeof setTimeout>>(undefined);
  const controls = useRef<MapControls>(null);

  const progress = useProgress(isStacked ? 1 : 0, TILT_MS);
  const [spread, stack] = useMemo(() => [getSpread(floors), getStack(floors)], [floors]);
  const offsets = useMemo(() => mixOffsets(spread, stack, progress), [spread, stack, progress]);
  const paths = useMemo(
    () => new Map(bridges.map((bridge) => [bridge.arrow.id, getBridgePath(board, bridge, offsets)])),
    [board, bridges, offsets],
  );

  const [painter] = useState(() => createPainter(board, gl.capabilities.getMaxAnisotropy()));
  const [changeCount, setChangeCount] = useState(0);

  const repaint = async () => {
    try {
      const isPainted = await painter.paint({
        floors,
        getSharpArea: ({ id, area }) => {
          const sheet = sheets.current.get(id);
          return sheet ? getSharpArea(area, sheet, camera, size.height * gl.getPixelRatio()) : null;
        },
      });
      if (!isPainted) return;
      invalidate();
      onReady();
    } catch {
      onFail();
    }
  };

  const markChanged = useCallback(
    (floorId: string) => {
      painter.markStale(floorId);
      setChangeCount((count) => count + 1);
    },
    [painter],
  );

  const readView = (): View => ({
    target: controls.current!.target.clone(),
    distance: controls.current!.getDistance(),
    polar: controls.current!.getPolarAngle(),
    azimuth: controls.current!.getAzimuthalAngle(),
  });

  const showView = (view: View) => {
    camera.position.copy(view.target).addScaledVector(toDirection(view), view.distance);
    controls.current!.target.copy(view.target);
    controls.current!.update();
  };

  const fly = (to: View, rise: number, duration: number, onEnd?: () => void) => {
    controls.current!.enabled = false;
    flight.current = {
      from: readView(),
      to,
      rise: [rig.current!.scale.z, rise],
      start: null,
      duration: prefersStill() ? 0 : duration,
      onEnd,
    };
    invalidate();
  };

  const visit = (to: View) => {
    if (flight.current?.onEnd) return;
    hasMoved.current = true;
    fly(to, 1, VISIT_MS);
  };

  const fitOn = (places: Offsets) => {
    const corners = getCorners(floors, places);
    if (corners.length > 0) visit(getFittedView(corners, readView(), size));
  };

  const visitBlock = (floorId: string, block: PlaitGeometry) => {
    const { x, y, width, height } = RectangleClient.getRectangleByPoints(block.points);
    const target = sheets.current.get(floorId)!.localToWorld(new Vector3(x + width / 2, y + height / 2, getBlockHeight(block)));
    const zoom = Math.min(size.width / width, size.height / height) * BLOCK_SHARE;
    visit({ ...readView(), target, distance: getDistance(zoom, size) });
  };

  const toScreen = (floorId: string, x: number, y: number, z = 0): OnScreen => {
    const point = sheets.current.get(floorId)!.localToWorld(new Vector3(x, y, z)).applyMatrix4(camera.matrixWorldInverse);
    const depth = -point.z;
    const { x: left, y: top } = point.applyMatrix4(camera.projectionMatrix);
    return { x: ((left + 1) / 2) * size.width, y: ((1 - top) / 2) * size.height, depth };
  };

  const land = (selectedIds: string[]): Camera => {
    if (!hasMoved.current) return home;
    const items = floors.flatMap((floor) =>
      floor.items.map((item): Anchor => {
        const [x, y] = RectangleClient.getCenterPoint(getRectangleByElements(board, [item], true));
        const block = floor.blocks.find(({ id }) => id === item.id);
        const height = block ? getBlockHeight(block) : 0;
        return { id: item.id, point: [x, y], ...toScreen(floor.id, x, y, height) };
      }),
    );
    const anchor = findAnchor(items, selectedIds, size);
    if (anchor) return landOn(anchor.point, anchor, getZoomAt(anchor.depth, size));
    const { target, distance } = readView();
    return centerCamera([target.x, target.z], size, MathUtils.clamp(getZoomAt(distance, size), MIN_ZOOM, MAX_ZOOM));
  };

  useImperativeHandle(ref, () => ({
    fit: () => fitOn(offsets),
    stack: (isOn) => fitOn(isOn ? stack : spread),
    move: (x, y) => controls.current?.pan(x, y),
    leave: (selectedIds) =>
      new Promise((resolve) => {
        const { polar, azimuth } = flight.current?.to ?? readView();
        const landing = land(selectedIds);
        fly(getFlatView(landing, size), MIN_RISE, TILT_MS, () =>
          resolve({ camera: landing, hasMoved: hasMoved.current, angle: { polar, azimuth } }),
        );
      }),
  }));

  useLayoutEffect(() => {
    const created = new MapControls(camera, gl.domElement);
    Object.assign(created, {
      zoomToCursor: true,
      maxPolarAngle: MAX_POLAR,
      minDistance: getDistance(MAX_ZOOM * 2, size),
      mouseButtons: { LEFT: MOUSE.ROTATE, MIDDLE: MOUSE.PAN, RIGHT: MOUSE.PAN },
      touches: { ONE: TOUCH.ROTATE, TWO: TOUCH.DOLLY_PAN },
    });
    controls.current = created;
    const handleChange = () => {
      if (!flight.current) hasMoved.current = true;
      invalidate();
    };
    created.addEventListener('change', handleChange);
    const stopSliding = slideWithTrackpad(gl.domElement, created);
    return () => {
      stopSliding();
      created.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera, gl, invalidate]);

  useLayoutEffect(() => {
    if (isOpen) return;
    showView(getFlatView(home, size));
    camera.updateMatrixWorld();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [home, size, isOpen]);

  useLayoutEffect(() => {
    const corners = [...getCorners(floors, spread), ...getCorners(floors, stack)];
    const whole = corners.length > 0 ? getFittedView(corners, readView(), size).distance : 0;
    controls.current!.maxDistance = FARTHEST * Math.max(whole, getFlatView(home, size).distance);
  }, [floors, spread, stack, home, size]);

  const tilt = useEffectEvent(() => {
    if (flight.current) return;
    const flat = getFlatView(home, size);
    showView(flat);
    hasMoved.current = false;
    fly({ ...flat, ...angle, distance: flat.distance * PULL_BACK }, 1, TILT_MS);
  });
  useEffect(() => {
    if (isOpen) tilt();
  }, [isOpen]);

  const paintChanges = useEffectEvent(repaint);
  useEffect(() => void paintChanges(), [floors, theme, changeCount]);
  useEffect(
    () => () => {
      clearTimeout(rest.current);
      painter.dispose();
    },
    [painter],
  );
  useEffect(() => invalidate(), [offsets, floors, paper, invalidate]);

  const placeLabels = () => {
    for (const { id, frame } of floors) {
      const label = labels.get(id);
      if (!label || !frame) continue;
      const [[left, top], [right, bottom]] = RectangleClient.getPoints(getFrameRect(frame));
      const corners = [[left, top], [right, top], [right, bottom], [left, bottom]].map(([x, y]) => toScreen(id, x, y));
      const isBeside = progress > 0.5;
      const corner = corners.reduce((best, next) => ((isBeside ? next.x < best.x : next.y < best.y) ? next : best));
      const isCornerShown = corner.x >= 0 && corner.x <= size.width;
      const edge = isBeside ? `${corner.x - LABEL_GAP}px - 100%` : `${corner.x}px`;
      const x = isCornerShown ? `clamp(${LABEL_GAP}px, ${edge}, ${size.width - LABEL_GAP}px - 100%)` : `calc(${edge})`;
      const y = isBeside ? `calc(${corner.y}px - 50%)` : `calc(${corner.y - LABEL_GAP}px - 100%)`;
      label.style.visibility = corner.depth > 0 ? 'visible' : 'hidden';
      const across = corners.map((point) => point.x);
      label.style.maxWidth = isBeside ? '' : `min(12rem, ${(Math.max(...across) - Math.min(...across)) / 2}px)`;
      label.style.transform = `translate(${x}, ${y})`;
    }
    for (const [id, path] of paths) {
      const label = labels.get(id);
      const middle = path[Math.floor(path.length / 2)];
      if (!label || !rig.current) continue;
      const { x, y, z } = rig.current.localToWorld(middle.clone()).project(camera);
      label.style.visibility = z < 1 ? 'visible' : 'hidden';
      label.style.transform = `translate(${((x + 1) / 2) * size.width}px, ${((1 - y) / 2) * size.height}px) translate(-50%, -50%)`;
    }
  };

  useFrame(() => {
    const now = performance.now();
    const current = flight.current;
    if (current) {
      current.start ??= now;
      const time = current.duration === 0 ? 1 : Math.min(1, (now - current.start) / current.duration);
      const eased = MathUtils.smoothstep(time, 0, 1);
      showView(mixViews(current.from, current.to, eased));
      rig.current!.scale.z = mix(...current.rise, eased);
      if (time < 1) {
        invalidate();
      } else {
        flight.current = null;
        controls.current!.enabled = true;
        current.onEnd?.();
      }
    }
    const distance = controls.current!.getDistance();
    camera.near = distance / 50;
    camera.far = distance * 50;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    placeLabels();
    background.copy(paper).lerp(MID_GREY, DESK_TONE * rig.current!.scale.z);

    const lens = new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    if (lens.equals(lastLens.current)) return;
    lastLens.current.copy(lens);
    clearTimeout(rest.current);
    if (isOpen) rest.current = setTimeout(() => setChangeCount((count) => count + 1), REST_MS);
  });

  return (
    <>
      <primitive attach="background" object={background} />
      <group ref={rig} rotation-x={-Math.PI / 2} scale={START_SCALE}>
        {floors.map((floor) => (
          <Sheet
            board={board}
            floor={floor}
            key={floor.id}
            materials={painter.getMaterials(floor.id)}
            offset={offsets.get(floor.id)!}
            onChange={markChanged}
            onVisit={(block) => visitBlock(floor.id, block)}
            ref={(group) => {
              if (group) sheets.current.set(floor.id, group);
              return () => void sheets.current.delete(floor.id);
            }}
            theme={theme}
          />
        ))}
        {floors.map(({ id, frame }) => frame && <FrameShadow frame={frame} key={id} offset={offsets.get(id)!} />)}
        {bridges.map(({ arrow }) => (
          <Bridge arrow={arrow} board={board} key={arrow.id} path={paths.get(arrow.id)!} />
        ))}
      </group>
    </>
  );
}
