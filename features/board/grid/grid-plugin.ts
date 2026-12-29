import { PlaitBoard, getViewBox } from '@plait/core';
import {
  DEFAULT_BOARD_BACKGROUND,
  GRID_DENSITIES,
  getBoardThemeMode,
  getGridColors,
  renderGridMarkup,
  type BoardBackground,
} from '@thinkix/shared';
import { STORAGE_KEYS } from '@/shared/constants';
import { CANVAS_MODE_ORDER } from './constants';

const OVERSCAN_PX = 200;

interface GridBoard extends PlaitBoard {
  getGridConfig: () => BoardBackground;
  setGridConfig: (config: Partial<BoardBackground>) => void;
  refreshGrid: () => void;
}

function getStoredGridConfig(): BoardBackground {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEYS.GRID_BACKGROUND) ?? '{}');
    const config: BoardBackground = { ...DEFAULT_BOARD_BACKGROUND, ...stored };
    const isValid =
      CANVAS_MODE_ORDER.includes(config.type) &&
      GRID_DENSITIES.includes(config.density) &&
      typeof config.showMajor === 'boolean';
    return isValid ? config : DEFAULT_BOARD_BACKGROUND;
  } catch {
    return DEFAULT_BOARD_BACKGROUND;
  }
}

function storeGridConfig(config: BoardBackground): void {
  try {
    localStorage.setItem(STORAGE_KEYS.GRID_BACKGROUND, JSON.stringify(config));
  } catch {
    console.warn('Failed to save grid config to localStorage');
  }
}

function getGridLayer(lowerHost: SVGGElement): SVGGElement {
  const existing = lowerHost.querySelector<SVGGElement>('.grid-layer');
  if (existing) return existing;

  const layer = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  layer.classList.add('grid-layer');
  lowerHost.appendChild(layer);
  return layer;
}

export function withGrid(board: PlaitBoard): PlaitBoard {
  const gridBoard = board as GridBoard;
  let config = getStoredGridConfig();
  let frameId: number | null = null;
  let drawnMarkup = '';

  const draw = () => {
    frameId = null;
    const lowerHost = PlaitBoard.getElementLowerHost(board);
    if (!lowerHost) return;

    const theme = getBoardThemeMode(board.theme);
    const { zoom } = board.viewport;
    const { x, y, width, height } = getViewBox(board);
    const overscan = OVERSCAN_PX / zoom;
    const layer = getGridLayer(lowerHost);
    const markup = renderGridMarkup(
      config,
      theme,
      {
        x: x - overscan,
        y: y - overscan,
        width: width + overscan * 2,
        height: height + overscan * 2,
      },
      zoom,
    );

    PlaitBoard.getHost(board).style.backgroundColor = getGridColors(config.type, theme).background;
    if (markup !== drawnMarkup || !layer.hasChildNodes()) {
      layer.innerHTML = markup;
      drawnMarkup = markup;
    }
  };

  gridBoard.refreshGrid = () => {
    frameId ??= requestAnimationFrame(draw);
  };
  gridBoard.getGridConfig = () => config;
  gridBoard.setGridConfig = (change) => {
    config = { ...config, ...change };
    storeGridConfig(config);
    gridBoard.refreshGrid();
  };

  const { onChange } = board;
  board.onChange = () => {
    onChange();
    gridBoard.refreshGrid();
  };

  return board;
}

export function getGridConfig(board: PlaitBoard): BoardBackground {
  return (board as Partial<GridBoard>).getGridConfig?.() ?? DEFAULT_BOARD_BACKGROUND;
}

export function setGridConfig(board: PlaitBoard, config: Partial<BoardBackground>): void {
  (board as Partial<GridBoard>).setGridConfig?.(config);
}

export function refreshGrid(board: PlaitBoard): void {
  (board as Partial<GridBoard>).refreshGrid?.();
}
