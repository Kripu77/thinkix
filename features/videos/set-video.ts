import { CoreTransforms, Transforms, PlaitBoard, idCreator, type PlaitElement, type Point } from '@plait/core';
import { MindElement, MindTransforms, createMindElement, type ImageData } from '@plait/mind';
import { getWords } from '@thinkix/plait-utils';
import type { Video } from '@thinkix/shared';
import { isPlaceholder } from '@/features/board/plugins/with-text-normalization';

const WIDTH = 240;
const HEIGHT = 135;

const getPicture = (video: Video) => ({ url: `/api/video-picture/${video.id}`, video });

export function createVideoChild(video: Video, title: string): MindElement {
  const child = createMindElement({ children: [{ text: title }] }, {});
  return { ...child, manualWidth: WIDTH, data: { ...child.data, image: { width: WIDTH, height: HEIGHT, ...getPicture(video) } } };
}

export function addVideo(board: PlaitBoard, node: MindElement, video: Video, title: string): void {
  const { topic } = node.data;
  const words = getWords(topic).trim();
  const isUnnamed = !words || isPlaceholder(words);
  const image = { width: WIDTH, height: HEIGHT, ...getPicture(video) };
  const changes = isUnnamed
    ? { data: { ...node.data, topic: { ...topic, children: [{ text: title }] }, image }, manualWidth: WIDTH }
    : { data: { ...node.data, image } };
  Transforms.setNode(board, changes, PlaitBoard.findPath(board, node));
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
  if (MindElement.isMindElement(board, element)) MindTransforms.removeImage(board, element as MindElement<ImageData>);
  else CoreTransforms.removeElements(board, [element]);
}
