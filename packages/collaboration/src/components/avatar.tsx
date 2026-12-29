import { cn } from '@thinkix/ui';
import { getColor } from '../user-identity';

const getInitials = (name: string) =>
  name.trim().split(/\s+/).slice(0, 2).map((word) => [...word][0]).join('').toUpperCase();

interface AvatarProps {
  userId?: string;
  name: string;
  /** Leave out where the name is already written beside it. */
  label?: string;
  className?: string;
}

/** Someone's initials on the colour of their cursor. */
export function Avatar({ userId, name, label, className }: AvatarProps) {
  return (
    <span
      aria-hidden={!label}
      aria-label={label}
      className={cn(
        'flex size-6 shrink-0 items-center justify-center rounded-full text-2xs font-semibold text-white select-none',
        className,
      )}
      role="img"
      style={{ backgroundColor: getColor(userId) }}
      title={label}
    >
      {getInitials(name)}
    </span>
  );
}
