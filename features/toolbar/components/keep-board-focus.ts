import type { PointerEvent } from 'react';

export function keepBoardFocus(event: PointerEvent): void {
  event.preventDefault();
  event.stopPropagation();
}
