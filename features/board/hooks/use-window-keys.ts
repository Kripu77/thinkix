import { useEffect, useEffectEvent } from 'react';

export function useWindowKeys(onKeyDown: (event: KeyboardEvent) => void, { isOff = false, capture = false } = {}): void {
  const handleKeyDown = useEffectEvent(onKeyDown);

  useEffect(() => {
    if (isOff) return;
    const listener = (event: KeyboardEvent) => handleKeyDown(event);
    window.addEventListener('keydown', listener, { capture });
    return () => window.removeEventListener('keydown', listener, { capture });
  }, [isOff, capture]);
}
