import { getGridColors, rgba, type BoardThemeMode } from './theme';
import type { BoardBackground, GridDensity } from './types';

export const GRID_DENSITIES: GridDensity[] = [8, 12, 16, 24, 32, 48];

export const DEFAULT_BOARD_BACKGROUND: BoardBackground = {
  type: 'blank',
  density: 24,
  showMajor: false,
};

export interface GridFrame {
  x: number;
  y: number;
  width: number;
  height: number;
}

const LINES_PER_MAJOR = 5;
const MAX_LINES_PER_AXIS = 5000;
const ISOMETRIC_ANGLE = Math.PI / 6;
const ISOMETRIC_SLOPE = Math.tan(ISOMETRIC_ANGLE);

function fadeInByZoom(zoom: number, minZoom: number, opacity: number): number {
  return opacity * Math.min(1, Math.max(0, (zoom - minZoom) / (1 - minZoom)));
}

function round(value: number): number {
  return Number(value.toFixed(3));
}

interface GridLine {
  isMajor: boolean;
  path: string;
}

function createLines(
  min: number,
  max: number,
  spacing: number,
  toPath: (position: number) => string,
): GridLine[] {
  let step = 1;
  while ((max - min) / (spacing * step) > MAX_LINES_PER_AXIS) step *= LINES_PER_MAJOR;

  const lines: GridLine[] = [];
  for (let index = Math.ceil(min / spacing / step) * step; index * spacing <= max; index += step) {
    lines.push({ isMajor: index % LINES_PER_MAJOR === 0, path: toPath(round(index * spacing)) });
  }
  return lines;
}

function createGridLines({ type, density }: BoardBackground, frame: GridFrame): GridLine[] {
  const left = round(frame.x);
  const top = round(frame.y);
  const right = round(frame.x + frame.width);
  const bottom = round(frame.y + frame.height);

  if (type === 'isometric') {
    const spacing = (density * 1.5) / Math.cos(ISOMETRIC_ANGLE);
    const topShift = top / ISOMETRIC_SLOPE;
    const bottomShift = bottom / ISOMETRIC_SLOPE;
    return [
      ...createLines(left - bottomShift, right - topShift, spacing, (x) =>
        `M${round(x + topShift)} ${top}L${round(x + bottomShift)} ${bottom}`),
      ...createLines(left + topShift, right + bottomShift, spacing, (x) =>
        `M${round(x - topShift)} ${top}L${round(x - bottomShift)} ${bottom}`),
    ];
  }

  const rows = createLines(top, bottom, density, (y) => `M${left} ${y}H${right}`);
  if (type === 'ruled') return rows;
  return [...rows, ...createLines(left, right, density, (x) => `M${x} ${top}V${bottom}`)];
}

function renderDots(density: number, color: string, frame: GridFrame, zoom: number): string {
  const screenSpacing = density * zoom;
  const scale = Math.min(Math.max(1, screenSpacing / 16), 3, screenSpacing / 8);
  const radius = round(Math.max(0.5, scale / zoom));
  const center = density / 2;
  // Centring the dot in its tile keeps the pattern from clipping it to a quarter circle.
  return (
    `<defs><pattern id="thinkix-grid-dots" x="${-center}" y="${-center}" width="${density}" height="${density}" patternUnits="userSpaceOnUse">` +
    `<circle cx="${center}" cy="${center}" r="${radius}" fill="${color}"/></pattern></defs>` +
    `<rect x="${round(frame.x)}" y="${round(frame.y)}" width="${round(frame.width)}" height="${round(frame.height)}" fill="url(#thinkix-grid-dots)"/>`
  );
}

function renderLines(lines: GridLine[], color: string, width: number): string {
  if (lines.length === 0) return '';
  return `<path d="${lines.map((line) => line.path).join('')}" fill="none" stroke="${color}" stroke-width="${round(width)}"/>`;
}

export function renderGridMarkup(
  background: BoardBackground,
  theme: BoardThemeMode,
  frame: GridFrame,
  zoom = 1,
): string {
  const { type, density, showMajor } = background;
  const colors = getGridColors(type, theme);

  if (type === 'blank' || zoom <= 0.25) return '';
  if (type === 'dot') {
    return renderDots(density, rgba(colors.primary, fadeInByZoom(zoom, 0.25, 0.6)), frame, zoom);
  }

  const majorOpacity = showMajor ? fadeInByZoom(zoom, 0.5, 0.7) : 0;
  const isMajor = (line: GridLine) => majorOpacity > 0 && line.isMajor;
  const lines = createGridLines(background, frame);

  return (
    renderLines(
      lines.filter((line) => !isMajor(line)),
      rgba(colors.primary, fadeInByZoom(zoom, 0.25, 0.5)),
      Math.max(0.25, 0.75 / zoom),
    ) +
    renderLines(lines.filter(isMajor), rgba(colors.major, majorOpacity), Math.max(0.5, 1.25 / zoom))
  );
}
