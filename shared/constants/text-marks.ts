import { TextBIcon, TextItalicIcon, TextStrikethroughIcon, TextUnderlineIcon, type Icon } from '@phosphor-icons/react';
import type { TextMark } from '@thinkix/plait-utils';
import { COMMAND_KEYS } from './command-keys';

export const TEXT_MARKS: { mark: TextMark; label: string; icon: Icon; keys?: string }[] = [
  { mark: 'bold', label: 'Bold', icon: TextBIcon, keys: COMMAND_KEYS.bold },
  { mark: 'italic', label: 'Italic', icon: TextItalicIcon, keys: COMMAND_KEYS.italic },
  { mark: 'underlined', label: 'Underline', icon: TextUnderlineIcon, keys: COMMAND_KEYS.underline },
  { mark: 'strike', label: 'Strikethrough', icon: TextStrikethroughIcon },
];
