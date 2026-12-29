import { isKeyHotkey } from 'is-hotkey';

const FIELDS = 'input, textarea, select, [contenteditable="true"]';
const KEEPS_ITS_KEYS = `form, ${FIELDS}, [role="dialog"], [role="menu"], [role="slider"]`;

const isWithin = (target: EventTarget | null, selector: string) =>
  target instanceof Element && target.closest(selector) !== null;

export const isField = (target: EventTarget | null) => isWithin(target, FIELDS);
export const keepsItsKeys = (target: EventTarget | null) => isWithin(target, KEEPS_ITS_KEYS);

export const isShortcut = (key: string, event: KeyboardEvent) => isKeyHotkey([`meta+${key}`, `ctrl+${key}`], event);
