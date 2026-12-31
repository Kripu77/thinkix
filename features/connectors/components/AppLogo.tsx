import Image, { type StaticImageData } from 'next/image';
import { cn } from '@thinkix/ui/lib/utils';
import type { ConnectorId } from '../catalog';
import github from '../logos/github.svg';

const LOGOS: Record<ConnectorId, StaticImageData> = { github };

export function AppLogo({ id, className }: { id: ConnectorId; className?: string }) {
  return (
    <span className={cn('grid size-10 shrink-0 place-items-center rounded-lg border border-edge bg-logo-tile', className)}>
      <Image alt="" className="h-auto w-[58%]" src={LOGOS[id]} />
    </span>
  );
}
