import { useCallback, useEffect, type Ref } from 'react';
import { CloudArrowDownIcon } from '@phosphor-icons/react';
import { usePicture } from '@thinkix/storage/pictures';
import { cn } from '@thinkix/ui';
import { showCard } from '@/features/pictures/picture-store';

interface PictureProps {
  src?: string;
  className?: string;
  ref?: Ref<HTMLImageElement>;
}

export const Picture = ({ src, className, ref }: PictureProps) => (
  <span className={cn('block overflow-hidden bg-card', className)}>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    {(src || ref) && <img alt="" className="size-full object-cover" draggable={false} ref={ref} src={src} />}
  </span>
);

export function BoardPicture({ boardId }: { boardId: string }) {
  const blob = usePicture(boardId)?.blob;
  useEffect(() => showCard(boardId), [boardId]);

  const showBlob = useCallback(
    (image: HTMLImageElement) => {
      const url = URL.createObjectURL(blob!);
      image.src = url;
      return () => URL.revokeObjectURL(url);
    },
    [blob],
  );
  return <Picture className="size-full" ref={blob && showBlob} />;
}

export const FarPicture = () => (
  <span className="grid size-full place-items-center bg-card text-muted-foreground">
    <CloudArrowDownIcon className="size-5.5" />
  </span>
);
