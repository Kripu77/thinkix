'use client';

import type { ComponentProps } from 'react';
import { Streamdown } from 'streamdown';

const COMPONENTS: ComponentProps<typeof Streamdown>['components'] = {
  img: ({ alt }) => <span className="text-muted-foreground">[Image: {alt || 'not shown'}]</span>,
};

export function Markdown(props: Omit<ComponentProps<typeof Streamdown>, 'components'>) {
  return <Streamdown {...props} components={COMPONENTS} />;
}
