import { getElementById, type PlaitBoard } from '@plait/core';
import { playVideo } from '@/features/videos/video-store';
import { findLinkedId, findPlayId, findVideoId, showLinkCard, showVideoCard } from './link-store';

export function openTapped(board: PlaitBoard, target: EventTarget | null): boolean {
  const linkedId = findLinkedId(target);
  const videoId = findVideoId(target);
  const video = findPlayId(target) && videoId ? getElementById(board, videoId) : undefined;

  if (linkedId) showLinkCard(linkedId);
  else if (video) playVideo(video);
  else if (videoId) showVideoCard(videoId);
  return Boolean(linkedId ?? videoId);
}
