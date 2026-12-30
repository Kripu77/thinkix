import { CoreTransforms, Transforms, PlaitBoard, idCreator, type PlaitElement, type Point } from '@plait/core';
import { MindElement, MindTransforms, createMindElement, type ImageData } from '@plait/mind';
import { getWords, VIDEO_SIZE } from '@thinkix/plait-utils';
import type { Video } from '@thinkix/shared';
import { isPlaceholder } from '@/features/board/plugins/with-text-normalization';

const { width: WIDTH, height: HEIGHT } = VIDEO_SIZE;

const getPicture = (video: Video) => ({ url: `/api/video-picture/${video.id}`, video });

export function createVideoChild(video: Video, title: string): MindElement {
  const child = createMindElement({ children: [{ text: title }] }, {});
  return { ...child, manualWidth: WIDTH, data: { ...child.data, image: { ...VIDEO_SIZE, ...getPicture(video) } } };
}

export function addVideo(board: PlaitBoard, node: MindElement, video: Video, title: string): void {
  const { topic } = node.data;
  const words = getWords(topic).trim();
  const isUnnamed = !words || isPlaceholder(words);
  const image = { ...VIDEO_SIZE, ...getPicture(video) };
  const data = { ...node.data, image, ...(isUnnamed && { topic: { ...topic, children: [{ text: title }] } }) };
  Transforms.setNode(board, { data, manualWidth: WIDTH }, PlaitBoard.findPath(board, node));
}

export function changeVideoAddress(board: PlaitBoard, element: PlaitElement, video: Video): void {
  const { data } = element;
  const changes = data ? { data: { ...data, image: { ...data.image, ...getPicture(video) } } } : getPicture(video);
  Transforms.setNode(board, changes, PlaitBoard.findPath(board, element));
}

export function insertVideo(board: PlaitBoard, video: Video, [x, y]: Point): void {
  const element = { id: idCreator(), type: 'image', points: [[x, y], [x + WIDTH, y + HEIGHT]], ...getPicture(video) } as PlaitElement;
  Transforms.insertNode(board, element, [board.children.length]);
  Transforms.addSelectionWithTemporaryElements(board, [element]);
}

export function removeVideo(board: PlaitBoard, element: PlaitElement): void {
  if (!MindElement.isMindElement(board, element)) return CoreTransforms.removeElements(board, [element]);
  Transforms.setNode(board, { manualWidth: null }, PlaitBoard.findPath(board, element));
  MindTransforms.removeImage(board, element as MindElement<ImageData>);
}
