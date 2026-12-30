'use client';

import type { ComponentProps } from 'react';
import { Button } from '@thinkix/ui';
import { openUpgrade } from './pro-store';

export function GetProButton({ children = 'Get Pro', ...props }: ComponentProps<typeof Button>) {
  return (
    <Button {...props} onClick={openUpgrade}>
      {children}
    </Button>
  );
}
