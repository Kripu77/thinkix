import Image, { type StaticImageData } from 'next/image';
import { cn } from '@thinkix/ui/lib/utils';
import type { ConnectorId } from '../catalog';
import github from '@/features/account/logos/github.svg';
import confluence from '../logos/confluence.svg';
import granola from '../logos/granola.png';
import jira from '../logos/jira.svg';
import linear from '../logos/linear.svg';
import notion from '../logos/notion.svg';
import posthog from '../logos/posthog.svg';

export const LOGOS: Record<ConnectorId, StaticImageData> = { github, linear, notion, jira, confluence, granola, posthog };

export function AppLogo({ id, className }: { id: ConnectorId; className?: string }) {
  return (
    <span className={cn('grid size-10 shrink-0 place-items-center rounded-lg border border-edge bg-logo-tile', className)}>
      <Image alt="" className="h-auto w-[58%]" src={LOGOS[id]} />
    </span>
  );
}
