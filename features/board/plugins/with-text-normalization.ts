import type { PlaitBoard, PlaitI18nBoard } from '@plait/core';
import { MindI18nKey } from '@plait/mind';
import { DrawI18nKey } from '@plait/draw';

const ENGLISH_TEXT: Record<string, string> = {
  [MindI18nKey.mindCentralText]: 'Core Idea',
  [MindI18nKey.abstractNodeText]: 'Summary',
  [DrawI18nKey.lineText]: 'Text',
  [DrawI18nKey.geometryText]: 'Text',
};

export const isPlaceholder = (words: string) => Object.values(ENGLISH_TEXT).includes(words);

export function withTextNormalization(board: PlaitBoard): PlaitBoard {
  const i18nBoard = board as PlaitBoard & PlaitI18nBoard;
  const getI18nValue = i18nBoard.getI18nValue?.bind(i18nBoard);
  i18nBoard.getI18nValue = (key: string) => ENGLISH_TEXT[key] ?? getI18nValue?.(key) ?? null;
  return board;
}
