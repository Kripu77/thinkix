import { useEffect, useRef, useState } from 'react';
import { MathUtils } from 'three';
import { mix, prefersStill } from '@/features/board/utils/camera';

export function useProgress(target: number, duration: number): number {
  const [progress, setProgress] = useState(target);
  const latest = useRef(target);

  useEffect(() => {
    const from = latest.current;
    if (from === target) return;
    const start = performance.now();
    const length = prefersStill() ? 0 : duration;
    const frame = { id: 0 };
    const tick = () => {
      const time = length === 0 ? 1 : Math.min(1, (performance.now() - start) / length);
      latest.current = mix(from, target, MathUtils.smoothstep(time, 0, 1));
      setProgress(latest.current);
      if (time < 1) frame.id = requestAnimationFrame(tick);
    };
    frame.id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame.id);
  }, [target, duration]);

  return progress;
}
