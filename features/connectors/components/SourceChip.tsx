import { GlobeIcon } from '@phosphor-icons/react';
import type { ReactNode } from 'react';
import { findAppOf } from '@/features/agent/sources';
import { AppLogo } from './AppLogo';

export interface SourceChipProps {
  children?: ReactNode;
  href?: string;
  title?: string;
}

export function SourceChip({ children, href = '', title }: SourceChipProps) {
  const app = findAppOf(href);
  return (
    <a
      className="inline-flex max-w-full items-center gap-1 rounded-md border border-edge bg-muted pr-1.5 pl-0.5 align-bottom text-xs leading-4 font-medium text-foreground no-underline outline-none transition-colors duration-150 hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
      href={href}
      rel="noopener noreferrer"
      target="_blank"
      title={title}
    >
      {app ? <AppLogo className="size-4 rounded-sm border-0" id={app} /> : <GlobeIcon className="size-4 p-0.5" />}
      <span className="truncate">{children}</span>
    </a>
  );
}
