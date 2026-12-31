import Image, { type StaticImageData } from 'next/image';
import { cn } from '@thinkix/ui/lib/utils';
import type { ConnectorId } from '../catalog';
import github from '@/features/account/logos/github.svg';
import linear from '../logos/linear.svg';
import notion from '../logos/notion.svg';

export const LOGOS: Partial<Record<ConnectorId, StaticImageData>> = { github, linear, notion };

export function AppLogo({ id, className }: { id: ConnectorId; className?: string }) {
  const logo = LOGOS[id];
  const tile = cn('grid size-10 shrink-0 place-items-center rounded-lg border border-edge', className);
  if (!logo) return <span aria-hidden className={cn(tile, 'bg-muted font-semibold uppercase')}>{id[0]}</span>;
  return (
    <span className={cn(tile, 'bg-logo-tile')}>
      <Image alt="" className="h-auto w-[58%]" src={logo} />
    </span>
  );
}
