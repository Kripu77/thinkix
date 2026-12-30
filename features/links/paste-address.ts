import { clearSelectedElement, getElementById, getSelectedElements, type PlaitBoard, type PlaitElement, type Point } from '@plait/core';
import { MindElement } from '@plait/mind';
import posthog from 'posthog-js';
import { readVideo, type Video } from '@thinkix/shared';
import { toast } from '@thinkix/ui';
import { addVideo, changeVideoAddress, createVideoChild, insertVideo, removeVideo } from '@/features/videos/set-video';
import { findFreePoint, insertChild, isShown, pasteLink } from './add-link';
import { readPreview, shortenTitle, type VideoProblem } from './read-preview';

const REASONS: Record<VideoProblem, string> = {
  embedding: 'This video only plays on YouTube.',
  private: 'This video is private.',
  gone: 'YouTube can’t find this video.',
};

async function checkVideo(url: string, video: Video): Promise<Video | null> {
  const { title, problem } = await readPreview(url).catch(() => ({ title: undefined, problem: undefined }));
  if (!problem) return { ...video, title };
  toast('Added as a link', { description: REASONS[problem] });
  return null;
}

function placeVideo(board: PlaitBoard, video: Video, picked: PlaitElement | undefined, point: Point): void {
  const title = video.title ? shortenTitle(video.title) : 'YouTube video';
  const isNode = picked && MindElement.isMindElement(board, picked);
  posthog.capture('link_added', { target: isNode ? 'mind_node' : 'canvas', kind: 'video' });
  if (isNode && MindElement.hasImage(picked)) insertChild(board, picked, createVideoChild(video, title));
  else if (isNode) addVideo(board, picked, video, title);
  else insertVideo(board, video, findFreePoint(board, picked, point));
}

export async function pasteAddress(board: PlaitBoard, url: string, point: Point): Promise<void> {
  const video = readVideo(url);
  if (!video) return pasteLink(board, url, point);

  const [picked] = getSelectedElements(board);
  const checked = await checkVideo(url, video);
  if (!isShown(board)) return;
  const target = picked && getElementById(board, picked.id);
  if (checked) placeVideo(board, checked, target, point);
  else pasteLink(board, url, point, target);
}

export async function changeVideo(board: PlaitBoard, element: PlaitElement, url: string): Promise<void> {
  const video = readVideo(url);
  const checked = video && (await checkVideo(url, video));
  const current = getElementById(board, element.id);
  if (!current || !isShown(board)) return;
  if (checked) return changeVideoAddress(board, current, checked);

  const { x, y } = board.getRectangle(current)!;
  removeVideo(board, current);
  clearSelectedElement(board);
  pasteLink(board, url, [x, y], getElementById(board, element.id));
}
