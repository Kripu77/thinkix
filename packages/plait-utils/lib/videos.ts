import type { PlaitElement } from '@plait/core';
import { isVideoId, type Video } from '@thinkix/shared';

export function getVideo(element: PlaitElement): Video | undefined {
  const { id, start, title } = element.data?.image?.video ?? element.video ?? {};
  if (!isVideoId(id)) return undefined;
  return { id, start: Number.isSafeInteger(start) ? start : undefined, title: typeof title === 'string' ? title : undefined };
}
