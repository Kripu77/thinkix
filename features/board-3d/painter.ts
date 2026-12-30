import { RectangleClient, getRectangleByElements, type PlaitBoard } from '@plait/core';
import { drawPictures, type BoardPicture } from '@thinkix/file-utils';
import { createFloorMaterials, disposeMaterials, setPicture, type FloorMaterials, type Layer } from './floor-material';
import { GROUND, type Floor } from './floors';
import { limitScale, type SharpArea } from './sharp-area';
import { getPaper, resolveColor } from './solids';

const OVERVIEW_SCALE = 1.5;
const OVERVIEW_PIXELS = 12_000_000;
const SHARP_PIXELS = 14_000_000;

interface Canvas {
  materials: FloorMaterials;
  painted: Floor | null;
  sharpKey: string;
}

interface Job extends BoardPicture {
  floorId: string;
  layer: Layer;
}

interface Scenery {
  floors: Floor[];
  getSharpArea: (floor: Floor) => SharpArea | null;
}

export function createPainter(board: PlaitBoard, anisotropy: number) {
  const canvases = new Map<string, Canvas>();
  const work: { isPainting: boolean; next: Scenery | null } = { isPainting: false, next: null };

  const getCanvas = (floorId: string): Canvas => {
    const canvas = canvases.get(floorId) ?? { materials: createFloorMaterials(), painted: null, sharpKey: '' };
    canvases.set(floorId, canvas);
    return canvas;
  };

  const planSharp = ({ floors, getSharpArea }: Scenery): Job[] => {
    const wanted = floors.flatMap((floor) => {
      const sharp = getSharpArea(floor);
      return sharp ? [{ floor, ...sharp }] : [];
    });
    return wanted.flatMap(({ floor, area, scale }) => {
      const canvas = getCanvas(floor.id);
      const key = [area.x, area.y, area.width, area.height, scale].map((value) => value.toFixed(2)).join();
      if (key === canvas.sharpKey && canvas.painted === floor) return [];
      canvas.sharpKey = key;
      const elements = floor.items.filter((item) =>
        RectangleClient.isHit(RectangleClient.inflate(getRectangleByElements(board, [item], true), 40), area),
      );
      return {
        floorId: floor.id,
        layer: 'detail' as const,
        hasGrid: floor.id === GROUND,
        elements,
        area,
        scale: limitScale(area, scale, SHARP_PIXELS / wanted.length),
      };
    });
  };

  const planOverviews = (floors: Floor[]): Job[] =>
    floors
      .filter((floor) => getCanvas(floor.id).painted !== floor)
      .map(({ id, items, area }) => ({
        floorId: id,
        layer: 'overview',
        hasGrid: id === GROUND,
        elements: items,
        area,
        scale: limitScale(area, OVERVIEW_SCALE, OVERVIEW_PIXELS / floors.length),
      }));

  const releaseGone = (floors: Floor[]) => {
    const ids = new Set(floors.map(({ id }) => id));
    for (const [id, { materials }] of canvases) {
      if (ids.has(id)) continue;
      disposeMaterials(materials);
      canvases.delete(id);
    }
  };

  const paintNow = async (scenery: Scenery): Promise<void> => {
    const { floors } = scenery;
    releaseGone(floors);
    const jobs = [...planOverviews(floors), ...planSharp(scenery)];
    floors.forEach((floor) => {
      const canvas = getCanvas(floor.id);
      canvas.painted = floor;
      const paper = getPaper(board, floor);
      canvas.materials.sheet.uniforms.paper.value.copy(resolveColor(paper, paper));
    });
    const pictures = await drawPictures(board, jobs);
    jobs.forEach(({ floorId, layer, area }, index) => {
      const canvas = canvases.get(floorId);
      if (!canvas) return;
      setPicture(canvas.materials, layer, { canvas: pictures[index], area }, anisotropy);
      const hasSharp = jobs.some((job) => job.floorId === floorId && job.layer === 'detail');
      if (!hasSharp) setPicture(canvas.materials, 'detail', null);
    });
  };

  const paint = async (scenery: Scenery): Promise<boolean> => {
    work.next = scenery;
    if (work.isPainting) return false;
    work.isPainting = true;
    try {
      while (work.next) {
        const { next } = work;
        work.next = null;
        await paintNow(next);
      }
    } finally {
      work.isPainting = false;
    }
    return true;
  };

  return {
    paint,
    getMaterials: (floorId: string) => getCanvas(floorId).materials,
    markStale: (floorId: string) => {
      getCanvas(floorId).painted = null;
    },
    dispose: () => canvases.forEach(({ materials }) => disposeMaterials(materials)),
  };
}
