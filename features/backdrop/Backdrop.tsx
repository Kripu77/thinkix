'use client';

import { useState } from 'react';
import { CustomShader, Shader } from 'shaders/react';
import { dots } from './dots';

function Dots({ host }: { host: HTMLElement }) {
  const [isAvailable, setIsAvailable] = useState(true);
  if (!isAvailable) return null;

  const theme = getComputedStyle(host);
  return (
    <Shader className="size-full" disableTelemetry onUnavailable={() => setIsAvailable(false)}>
      <CustomShader
        page={theme.getPropertyValue('--background')}
        pen={theme.getPropertyValue('--foreground')}
        spark={theme.getPropertyValue('--spark')}
        speed={matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1}
        src={dots}
      />
    </Shader>
  );
}

export function Backdrop() {
  const [host, setHost] = useState<HTMLElement | null>(null);
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10" ref={setHost}>
      {host && <Dots host={host} />}
    </div>
  );
}
