import Image, { type StaticImageData } from 'next/image';
import { cn } from '@thinkix/ui/lib/utils';
import type { ConnectorId } from '../catalog';
import github from '@/features/account/logos/github.svg';
import linear from '../logos/linear.svg';
import notion from '../logos/notion.svg';

export const LOGOS: Record<ConnectorId, StaticImageData> = { github, linear, notion };

export function AppLogo({ id, className }: { id: ConnectorId; className?: string }) {
  return (
    <span className={cn('grid size-10 shrink-0 place-items-center rounded-lg border border-edge bg-logo-tile', className)}>
      <Image alt="" className="h-auto w-[58%]" src={LOGOS[id]} />
    </span>
  );
}
