import type { PlaitElement } from '@plait/core';
import posthog from 'posthog-js';
import { getVideo } from '@thinkix/plait-utils';
import { create } from 'zustand';

interface VideoStore {
  playing: { elementId: string; videoId: string } | null;
  player: HTMLElement | null;
  isInside: boolean;
}

export const useVideoStore = create<VideoStore>(() => ({ playing: null, player: null, isInside: false }));

export function playVideo(element: PlaitElement): void {
  const video = getVideo(element);
  if (!video) return;
  posthog.capture('video_played');
  useVideoStore.setState({ playing: { elementId: element.id, videoId: video.id } });
}

export const stopVideo = () => useVideoStore.setState({ playing: null });
export const setPlayer = (player: HTMLElement | null) => useVideoStore.setState({ player });

export function enterPlayer(): void {
  useVideoStore.setState({ isInside: true });
  useVideoStore.getState().player?.querySelector('iframe')?.focus();
}
