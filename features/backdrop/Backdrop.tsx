'use client';

import { useEffect, useRef } from 'react';

export function Backdrop() {
  const place = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const visit = new AbortController();
    const draw = async () => {
      const { drawInk } = await import('./draw-ink');
      if (place.current && !visit.signal.aborted) drawInk(place.current, visit.signal);
    };
    const drawWhenIdle = () => (window.requestIdleCallback ?? setTimeout)(draw);

    if (document.readyState === 'complete') drawWhenIdle();
    else window.addEventListener('load', drawWhenIdle, { once: true, signal: visit.signal });
    return () => visit.abort();
  }, []);

  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-x-0 top-0 -z-10 overflow-hidden opacity-0 transition-opacity duration-200 data-drawn:opacity-100"
      ref={place}
    />
  );
}
