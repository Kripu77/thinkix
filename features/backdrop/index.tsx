'use client';

import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';

const LivingDots = dynamic(() => import('./Backdrop').then((mod) => mod.Backdrop), { ssr: false });

export function Backdrop() {
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    if (!('gpu' in navigator)) return;
    const visit = new AbortController();
    const { signal } = visit;
    const start = () => !signal.aborted && setIsReady(true);
    const startWhenIdle = () => (window.requestIdleCallback ?? setTimeout)(start);

    if (document.readyState === 'complete') startWhenIdle();
    else window.addEventListener('load', startWhenIdle, { once: true, signal });
    return () => visit.abort();
  }, []);

  return isReady && <LivingDots />;
}
