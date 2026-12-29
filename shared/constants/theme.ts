import { ATTACHED_ELEMENT_CLASS_NAME } from '@plait/core';

const FLOATING_SURFACE = `${ATTACHED_ELEMENT_CLASS_NAME} rounded-xl bg-card text-card-foreground shadow-float`;

const ICON_BUTTON =
  'rounded-md text-foreground hover:bg-accent disabled:opacity-35 [&_svg]:stroke-current [&_svg]:stroke-6';

const TOOLBAR_BUTTON = `size-9 [&_svg:not([class*='size-'])]:size-5 ${ICON_BUTTON}`;

export const THEME = {
  surface: {
    floating: FLOATING_SURFACE,
  },
  toolbar: {
    container: `inline-flex items-center gap-0.5 p-1 ${FLOATING_SURFACE}`,
    button: TOOLBAR_BUTTON,
    floatingButton: `${FLOATING_SURFACE} ${TOOLBAR_BUTTON} h-11 w-auto min-w-11 rounded-xl`,
    buttonSelected:
      'bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground',
    separator: 'mx-1 h-5 w-px shrink-0 bg-input',
    icon: 'size-5',
  },
  control: {
    container: `inline-flex items-center gap-0.5 p-1 ${FLOATING_SURFACE}`,
    button: `size-9 ${ICON_BUTTON}`,
    icon: 'size-4.5',
  },
} as const;
