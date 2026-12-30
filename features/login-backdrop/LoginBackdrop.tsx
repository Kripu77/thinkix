'use client';

import { useState } from 'react';
import { RadialGradient, Satin, Shader } from 'shaders/react';

const FOLD_ANGLE = 62;
const FADE = [
  { position: 0, share: 100 },
  { position: 0.28, share: 45 },
  { position: 0.6, share: 12 },
  { position: 1, share: 0 },
];
const LOOKS = {
  dark: { strength: 1, silk: { color: 'dimgray', foldDepth: 0.5, fill: 0.1, bloom: 0.5 } },
  light: { strength: 0.45, silk: { color: 'white', foldDepth: 0.2, fill: 1, bloom: 0.7 } },
};

function mixSpark(share: number): string {
  const probe = document.createElement('i');
  probe.style.color = `color-mix(in oklab, var(--spark) ${share}%, var(--card))`;
  document.body.append(probe);
  const { color } = getComputedStyle(probe);
  probe.remove();
  return color;
}

function readTheme() {
  const isDark = getComputedStyle(document.documentElement).colorScheme === 'dark';
  const { strength, silk } = isDark ? LOOKS.dark : LOOKS.light;
  return {
    silk,
    stops: FADE.map(({ position, share }) => ({ position, color: mixSpark(share * strength) })),
    speed: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 0.35,
  };
}

export function LoginBackdrop() {
  const [isAvailable, setIsAvailable] = useState(true);
  const [{ silk, stops, speed }] = useState(readTheme);
  if (!isAvailable) return null;

  return (
    <div aria-hidden className="pointer-events-none fixed inset-x-0 top-15 bottom-0 -z-10">
      <Shader className="size-full" disableTelemetry onUnavailable={() => setIsAvailable(false)}>
        <RadialGradient
          aspect={0.8}
          center={{ x: 0.06, y: 1.08 }}
          colorSpace="oklab"
          radius={1.3}
          stops={stops}
        />
        <Satin
          {...silk}
          blendMode="multiply"
          breeze={0.35}
          fiberAngle={FOLD_ANGLE}
          foldCount={4}
          foldDirection={FOLD_ANGLE}
          foldWidth={0.36}
          gloss={0.3}
          highlightColor="white"
          pinning={0.25}
          sheen={0.3}
          speed={speed}
          weave={0}
        />
      </Shader>
    </div>
  );
}
