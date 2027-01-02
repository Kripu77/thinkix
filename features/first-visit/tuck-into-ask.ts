import { RectangleClient } from '@plait/core';
import { ASK_BUTTON_ID } from '@/features/agent/agent-store';
import { prefersStill } from '@/features/board/utils/camera';

const findCentre = (element: Element) => RectangleClient.getCenterPoint(element.getBoundingClientRect());

export async function tuckIntoAsk(box: HTMLElement): Promise<void> {
  const ask = document.getElementById(ASK_BUTTON_ID);
  if (!ask || prefersStill()) return;
  const [fromX, fromY] = findCentre(box);
  const [toX, toY] = findCentre(ask);
  const end = { opacity: 0, transform: `translate(${toX - fromX}px, ${toY - fromY}px) scale(0.1)` };
  const shrinking = box.animate([{ opacity: 1 }, { opacity: 1, offset: 0.6 }, end], {
    duration: 200,
    easing: 'cubic-bezier(0.3, 0.4, 0.3, 1)',
    fill: 'forwards',
  });
  await shrinking.finished.catch(() => undefined);
}
