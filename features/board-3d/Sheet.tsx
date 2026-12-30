import { useEffect, useMemo, type Ref } from 'react';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import { PlaitElement, RectangleClient, type PlaitBoard } from '@plait/core';
import type { PlaitGeometry } from '@plait/draw';
import type { BoardThemeMode } from '@thinkix/shared';
import { PlaneGeometry, type Group, type Vector3 } from 'three';
import { watchDrawings } from '@/features/board/utils/watch-drawings';
import { setShadow, type FloorMaterials } from './floor-material';
import type { Floor } from './floors';
import { createShadow, createSolids } from './solids';

interface SheetProps {
  board: PlaitBoard;
  floor: Floor;
  theme: BoardThemeMode;
  offset: Vector3;
  materials: FloorMaterials;
  onChange: (floorId: string) => void;
  onVisit: (block: PlaitGeometry) => void;
  ref: Ref<Group>;
}

export function Sheet({ board, floor, theme, offset, materials, onChange, onVisit, ref }: SheetProps) {
  const { id, area, items, blocks } = floor;
  const plane = useMemo(
    () => new PlaneGeometry(area.width, area.height).translate(area.x + area.width / 2, area.y + area.height / 2, 0),
    [area],
  );
  const solids = useMemo(() => createSolids(board, floor, theme), [board, floor, theme]);
  useEffect(() => () => plane.dispose(), [plane]);
  useEffect(() => () => solids.dispose(), [solids]);

  const invalidate = useThree((state) => state.invalidate);
  useEffect(() => {
    const shadow = createShadow(board, floor);
    setShadow(materials, shadow);
    invalidate();
    return () => shadow.dispose();
  }, [board, floor, materials, invalidate]);

  useEffect(() => {
    const drawings = items.flatMap((item) => PlaitElement.getContainerG(item, { suppressThrow: true }) ?? []);
    return watchDrawings(drawings, () => onChange(id)).stop;
  }, [id, items, onChange]);

  const visit = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    const { x, y } = event.eventObject.worldToLocal(event.point.clone());
    const block = blocks.findLast(({ points }) => RectangleClient.isPointInRectangle(RectangleClient.getRectangleByPoints(points), [x, y]));
    if (block) onVisit(block);
  };

  return (
    <group position={offset} ref={ref}>
      <mesh geometry={plane} material={materials.sheet} renderOrder={floor.level} />
      <mesh geometry={solids} material={materials.solid} onDoubleClick={visit} />
    </group>
  );
}
