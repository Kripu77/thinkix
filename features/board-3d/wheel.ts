import type { MapControls } from 'three/addons/controls/MapControls.js';

const NOTCH = 120;

type Wheel = WheelEvent & { wheelDeltaY?: number };

export function isTrackpad({ deltaMode, deltaX, deltaY, wheelDeltaY = 0 }: Wheel): boolean {
  if (deltaMode !== 0) return false;
  const isNotch = deltaX === 0 && wheelDeltaY !== 0 && wheelDeltaY % NOTCH === 0;
  return !isNotch || wheelDeltaY === -3 * deltaY;
}

export function slideWithTrackpad(element: HTMLElement, controls: MapControls): () => void {
  const pinch = { scale: 1 };
  const watch = new AbortController();
  const options = { capture: true, passive: false, signal: watch.signal };

  const handleWheel = (event: WheelEvent) => {
    if (event.ctrlKey || event.metaKey || !isTrackpad(event)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (controls.enabled) controls.pan(-event.deltaX, -event.deltaY);
  };
  // Safari sends a pinch as its own event, not as a wheel.
  const handlePinch = (event: Event) => {
    event.preventDefault();
    const { scale, clientX, clientY } = event as MouseEvent & { scale: number };
    const deltaY = event.type === 'gesturestart' ? 0 : -100 * Math.log(scale / pinch.scale);
    pinch.scale = scale;
    element.dispatchEvent(new WheelEvent('wheel', { ctrlKey: true, clientX, clientY, deltaY }));
  };

  element.addEventListener('wheel', handleWheel, options);
  element.addEventListener('gesturestart', handlePinch, options);
  element.addEventListener('gesturechange', handlePinch, options);
  return () => watch.abort();
}
