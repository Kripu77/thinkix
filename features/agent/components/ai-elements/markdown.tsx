'use client';

import type { ComponentProps } from 'react';
import { Streamdown } from 'streamdown';

const COMPONENTS: ComponentProps<typeof Streamdown>['components'] = {
  // An image address can leak board text to another server.
  img: ({ alt }) => <span className="text-muted-foreground">[Image: {alt || 'not shown'}]</span>,
};

// Leave Mermaid out: its diagrams can load images.
export function Markdown(props: Omit<ComponentProps<typeof Streamdown>, 'components'>) {
  return <Streamdown {...props} components={COMPONENTS} />;
}
