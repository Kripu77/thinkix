'use client';

import type { ComponentProps } from 'react';
import { Streamdown } from 'streamdown';

const COMPONENTS: ComponentProps<typeof Streamdown>['components'] = {
  // An image address can carry the text of other boards to an outside server without a click.
  img: ({ alt }) => <span className="text-muted-foreground">[Image: {alt || 'not shown'}]</span>,
};

/** Text from the assistant, which must load nothing from outside. Leave Mermaid out: its diagrams can hold images. */
export function Markdown(props: Omit<ComponentProps<typeof Streamdown>, 'components'>) {
  return <Streamdown {...props} components={COMPONENTS} />;
}
