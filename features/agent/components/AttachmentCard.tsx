import { FileTextIcon } from '@phosphor-icons/react';
import type { FileUIPart } from 'ai';
import { Shimmer } from './ai-elements/shimmer';
import { RemoveButton } from './RemoveButton';

interface AttachmentCardProps {
  name: string;
  part?: FileUIPart;
  onRemove?: () => void;
}

export function AttachmentCard({ name, part, onRemove }: AttachmentCardProps) {
  const isPicture = part?.mediaType.startsWith('image/');
  return (
    <span
      className="inline-flex h-10 max-w-44 items-center gap-2 rounded-md border bg-muted pr-2.5 text-xs"
      data-testid="attachment"
      title={name}
    >
      {isPicture ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img alt="" className="h-full w-10 shrink-0 rounded-l-md object-cover" src={part?.url} />
      ) : (
        <FileTextIcon className="ml-2.5 size-4 shrink-0" />
      )}
      {part ? <span className="truncate">{name}</span> : <Shimmer className="truncate">{name}</Shimmer>}
      {onRemove && <RemoveButton label={`Remove ${name}`} onClick={onRemove} />}
    </span>
  );
}
