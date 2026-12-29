import type { EmojiProps, PlaitMindBoard, PlaitMindEmojiBoard, WithMindOptions } from '@plait/mind';
import type { PlaitBoard, PlaitOptionsBoard } from '@plait/core';
import { renderComponent } from './render-component';

const MIND_OPTIONS_KEY = 'plait-mind-plugin-key';

function Emoji({ emojiItem }: EmojiProps) {
  return <span>{emojiItem.name}</span>;
}

export function addEmojiRenderer(board: PlaitBoard): PlaitBoard {
  const emojiBoard = board as PlaitBoard & PlaitMindBoard & PlaitMindEmojiBoard;

  (board as PlaitOptionsBoard).setPluginOptions<WithMindOptions>(MIND_OPTIONS_KEY, {
    emojiPadding: 0,
    spaceBetweenEmojis: 4,
  });

  emojiBoard.renderEmoji = (container, props) => {
    const host = container.appendChild(document.createElement('span'));
    return renderComponent(Emoji, host, props);
  };

  return emojiBoard;
}
