import { useEffect, useState } from 'react';
import { PlaitBoard, getViewBox } from '@plait/core';
import { observeBoardGeometry } from '@thinkix/collaboration';

function createLayer(className: string) {
  const layer = document.createElement('div');
  layer.className = `pointer-events-none relative h-0 ${className}`;
  return layer;
}

export function useBoardLayer(board: PlaitBoard, className: string): HTMLElement {
  const [layer] = useState(() => createLayer(className));

  useEffect(() => {
    const container = PlaitBoard.getViewportContainer(board);
    const followViewBox = () => {
      const { x, y, width, height } = getViewBox(board);
      const { zoom } = board.viewport;
      layer.style.setProperty('--left', `${x}px`);
      layer.style.setProperty('--top', `${y}px`);
      layer.style.setProperty('--zoom', `${zoom}`);
      layer.style.setProperty('--width', `${width * zoom}px`);
      layer.style.setProperty('--height', `${height * zoom}px`);
      layer.style.setProperty('--shown-width', `${container.clientWidth}px`);
      layer.style.setProperty('--shown-height', `${container.clientHeight}px`);
    };
    container.prepend(layer);
    followViewBox();
    const stopObserving = observeBoardGeometry(board, followViewBox);
    return () => {
      stopObserving();
      layer.remove();
    };
  }, [board, layer]);

  return layer;
}
