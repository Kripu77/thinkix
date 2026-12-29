import type { PlaitElement } from '@plait/core';
import type { ReactNode } from 'react';

interface FrameActionsProps {
  /** Whatever is selected. The actions show only for a single frame. */
  elements: PlaitElement[];
}

export const FrameActions: (props: FrameActionsProps) => ReactNode = () => null;
