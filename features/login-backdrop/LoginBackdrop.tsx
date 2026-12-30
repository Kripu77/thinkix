'use client';

import { useState } from 'react';
import { CustomShader, Shader } from 'shaders/react';
import { galaxy } from './galaxy';

function Galaxy({ host }: { host: HTMLElement }) {
  const [isAvailable, setIsAvailable] = useState(true);
  if (!isAvailable) return null;

  const theme = getComputedStyle(host);
  return (
    <Shader className="size-full" disableTelemetry onUnavailable={() => setIsAvailable(false)}>
      <CustomShader
        arms={theme.getPropertyValue('--spark')}
        center={{ x: 0.24, y: 0.56 }}
        core={theme.getPropertyValue('--spark-glow')}
        page={theme.getPropertyValue('--background')}
        speed={matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 0.5}
        src={galaxy}
        stars={theme.getPropertyValue('--foreground')}
      />
    </Shader>
  );
}

export function LoginBackdrop() {
  const [host, setHost] = useState<HTMLElement | null>(null);
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10" ref={setHost}>
      {host && <Galaxy host={host} />}
    </div>
  );
}
