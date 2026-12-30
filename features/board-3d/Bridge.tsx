import { useEffect, useMemo, useState } from 'react';
import type { PlaitBoard } from '@plait/core';
import { getArrowLinePoints, getStrokeColorByElement, getStrokeWidthByElement, type PlaitArrowLine } from '@plait/draw';
import { DoubleSide, Quaternion, Vector3 } from 'three';
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { getBackground } from '@thinkix/file-utils';
import type { Bridge as BridgeData } from './floors';
import type { Offsets } from './layout';
import { BLOCK_HEIGHT, resolveColor } from './solids';

const STEPS = 32;
const ARCH_RATIO = 0.12;
const MAX_ARCH = 70;
const HEAD_LENGTH = 7;
const HEAD_RADIUS = 2.6;
const CONE_AXIS = new Vector3(0, 1, 0);

export function getBridgePath(board: PlaitBoard, { arrow, from, to }: BridgeData, offsets: Offsets): Vector3[] {
  const line = getArrowLinePoints(board, arrow);
  const [start, end] = [
    { floorId: from, point: line[0] },
    { floorId: to, point: line[line.length - 1] },
  ].map(({ floorId, point: [x, y] }) => new Vector3(x, y, BLOCK_HEIGHT / 2).add(offsets.get(floorId)!));
  const arch = Math.min(start.distanceTo(end) * ARCH_RATIO, MAX_ARCH);
  return Array.from({ length: STEPS + 1 }, (_, step) => {
    const progress = step / STEPS;
    const lift = new Vector3(0, 0, arch * Math.sin(Math.PI * progress));
    return start.clone().lerp(end, progress).add(lift);
  });
}

interface BridgeProps {
  board: PlaitBoard;
  arrow: PlaitArrowLine;
  path: Vector3[];
}

export function Bridge({ board, arrow, path }: BridgeProps) {
  const width = getStrokeWidthByElement(arrow);
  const color = resolveColor(getStrokeColorByElement(board, arrow), getBackground(board).color);
  const [line] = useState(() => new Line2(new LineGeometry(), new LineMaterial({ worldUnits: true, side: DoubleSide })));
  const geometry = useMemo(() => new LineGeometry().setPositions(path.flatMap((point) => point.toArray())), [path]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => line.material.dispose(), [line]);

  const heads = [
    { marker: arrow.source.marker, tip: path[0], before: path[1] },
    { marker: arrow.target.marker, tip: path[STEPS], before: path[STEPS - 1] },
  ].filter(({ marker }) => marker !== 'none');

  return (
    <>
      <primitive geometry={geometry} material-color={color} material-linewidth={width} object={line} />
      {heads.map(({ tip, before }, index) => {
        const direction = tip.clone().sub(before).normalize();
        const length = HEAD_LENGTH * Math.max(width, 1.5);
        return (
          <mesh
            key={index}
            position={tip.clone().addScaledVector(direction, -length / 2)}
            quaternion={new Quaternion().setFromUnitVectors(CONE_AXIS, direction)}
          >
            <coneGeometry args={[HEAD_RADIUS * Math.max(width, 1.5), length, 16]} />
            <meshBasicMaterial color={color} />
          </mesh>
        );
      })}
    </>
  );
}
