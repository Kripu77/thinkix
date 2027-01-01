import type { PlaitElement } from '@plait/core';
import { isVideoId, type Video } from '@thinkix/shared';

// YouTube allows no player smaller than 200 each way.
export const VIDEO_SIZE = { width: 356, height: 200 };

export const getPicture = (video: Video) => ({ url: `/api/video-picture/${video.id}`, video });

export function getVideo(element: PlaitElement): Video | undefined {
  const { id, start, title } = element.data?.image?.video ?? element.video ?? {};
  if (!isVideoId(id)) return undefined;
  return { id, start: Number.isSafeInteger(start) ? start : undefined, title: typeof title === 'string' ? title : undefined };
}
