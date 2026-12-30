'use client';

import { useEffect, useState } from 'react';
import { Circle, DotGrid, Line, Shader, SolidColor } from 'shaders/react';
import { useJoined } from './joined';

const HEIGHT = 0.84;
const HALF_GAP = 0.06;
const JOIN_MS = 200;

const prefersStill = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function readColors() {
  const style = getComputedStyle(document.documentElement);
  const read = (token: string) => style.getPropertyValue(token);
  return { page: read('--background'), dots: read('--muted-foreground'), line: read('--spark') };
}

function useHalfGap(): number {
  const isJoined = useJoined((state) => state.isJoined);
  const [halfGap, setHalfGap] = useState(HALF_GAP);

  useEffect(() => {
    if (!isJoined || prefersStill()) return;
    const start = performance.now();
    const frame = { id: 0 };
    const step = (now: number) => {
      const left = Math.max(0, 1 - (now - start) / JOIN_MS);
      setHalfGap(HALF_GAP * left ** 2);
      if (left > 0) frame.id = requestAnimationFrame(step);
    };
    frame.id = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(frame.id);
      setHalfGap(HALF_GAP);
    };
  }, [isJoined]);

  return halfGap;
}

export function LoginBackdrop() {
  const [isAvailable, setIsAvailable] = useState(true);
  const [colors] = useState(readColors);
  const halfGap = useHalfGap();
  if (!isAvailable) return null;

  return (
    <div aria-hidden className="pointer-events-none fixed inset-x-0 top-15 bottom-0 -z-10">
      <Shader className="size-full" disableTelemetry onUnavailable={() => setIsAvailable(false)}>
        <SolidColor color={colors.page} />
        <DotGrid color={colors.dots} density={35} dotSize={0.1} opacity={0.3} />
        {[0.3, 0.7].map((x) => (
          <Line
            key={x}
            color={colors.line}
            thickness={0.002}
            pointA={{ x, y: HEIGHT }}
            pointB={{ x: x < 0.5 ? 0.5 - halfGap : 0.5 + halfGap, y: HEIGHT }}
          />
        ))}
        {[0.3, 0.7].map((x) => (
          <Circle center={{ x, y: HEIGHT }} color={colors.line} key={x} radius={0.014} />
        ))}
      </Shader>
    </div>
  );
}
