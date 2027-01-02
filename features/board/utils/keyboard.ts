import { isCodeHotkey, isKeyHotkey } from 'is-hotkey';
import { TEXT_MARKS } from '@/shared/constants';

const FIELDS = 'input, textarea, select, [contenteditable="true"]';
const KEEPS_ITS_KEYS = `form, ${FIELDS}, [role="dialog"], [role="menu"], [role="slider"]`;

const CONTROLS = '[role="dialog"], [role="toolbar"]';
const CONTROL_KEYS = ['enter', 'space', 'tab', 'shift+tab'];

const isWithin = (target: EventTarget | null, selector: string) =>
  target instanceof Element && target.closest(selector) !== null;

export const isField = (target: EventTarget | null) => isWithin(target, FIELDS);
export const keepsItsKeys = (target: EventTarget | null) => isWithin(target, KEEPS_ITS_KEYS);

export const isForControl = (event: KeyboardEvent) => isWithin(event.target, CONTROLS) && isKeyHotkey(CONTROL_KEYS, event);

export function isShortcut(keys: string, event: KeyboardEvent): boolean {
  const combos = [keys.replace('mod', 'meta'), keys.replace('mod', 'ctrl')];
  // Option and Shift change the character, so the physical key counts too.
  return isKeyHotkey(combos, event) || isCodeHotkey(combos, event);
}

export const findTextMark = (event: KeyboardEvent) => TEXT_MARKS.find(({ keys }) => keys && isShortcut(keys, event))?.mark;
