import type { CSSProperties } from 'react';
import type { CollectionColor } from '@thinkix/collections';
import { cn } from '@thinkix/ui';
import { GLYPHS } from '../glyphs';
import type { Look } from '../store';

export const toTint = (color: CollectionColor) => ({ '--tint': `var(--collection-${color})` }) as CSSProperties;

export function BareGlyph({ icon, color, className }: Look & { className?: string }) {
  const Icon = GLYPHS[icon];
  return <Icon className={cn('shrink-0 text-(--tint)', className)} style={toTint(color)} weight="fill" />;
}

export function Glyph({ icon, color, className }: Look & { className?: string }) {
  const Icon = GLYPHS[icon];
  return (
    <span className={cn('grid size-6.5 shrink-0 place-items-center rounded-md bg-(--tint)/15 text-(--tint) [&_svg]:size-[58%]!', className)} style={toTint(color)}>
      <Icon weight="fill" />
    </span>
  );
}

export const Dot = ({ color, className }: { color: CollectionColor; className?: string }) => (
  <span className={cn('size-2 shrink-0 rounded-full bg-(--tint)', className)} style={toTint(color)} />
);
