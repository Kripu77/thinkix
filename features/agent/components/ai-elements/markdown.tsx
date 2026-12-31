'use client';

import type { ComponentProps } from 'react';
import dynamic from 'next/dynamic';
import { Streamdown } from 'streamdown';
import type { SourceChipProps } from '@/features/connectors/components/SourceChip';
import { SOURCE_TAG } from '../../sources';

const SourceChip = dynamic<SourceChipProps>(
  () => import('@/features/connectors/components/SourceChip').then((module) => module.SourceChip),
  { ssr: false },
);

const COMPONENTS: ComponentProps<typeof Streamdown>['components'] = {
  img: ({ alt }) => <span className="text-muted-foreground">[Image: {alt || 'not shown'}]</span>,
  [SOURCE_TAG]: (props) => <SourceChip {...(props as SourceChipProps)} />,
};

export function Markdown(props: Omit<ComponentProps<typeof Streamdown>, 'components'>) {
  return <Streamdown {...props} components={COMPONENTS} />;
}
