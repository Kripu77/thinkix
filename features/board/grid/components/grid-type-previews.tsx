import type { GridType } from '@thinkix/shared';

export const GRID_TYPE_PREVIEWS: Record<GridType, React.ReactNode> = {
  blank: (
    <div className="w-full h-full rounded bg-muted/50 border border-border" />
  ),
  dot: (
    <div className="w-full h-full rounded bg-muted/50 border border-border flex items-center justify-center">
      <svg viewBox="0 0 24 24" className="w-[62%] h-[62%] text-muted-foreground" aria-hidden="true">
        <circle cx="6" cy="6" r="1.5" fill="currentColor" />
        <circle cx="12" cy="6" r="1.5" fill="currentColor" />
        <circle cx="18" cy="6" r="1.5" fill="currentColor" />
        <circle cx="6" cy="12" r="1.5" fill="currentColor" />
        <circle cx="12" cy="12" r="1.5" fill="currentColor" />
        <circle cx="18" cy="12" r="1.5" fill="currentColor" />
        <circle cx="6" cy="18" r="1.5" fill="currentColor" />
        <circle cx="12" cy="18" r="1.5" fill="currentColor" />
        <circle cx="18" cy="18" r="1.5" fill="currentColor" />
      </svg>
    </div>
  ),
  square: (
    <div className="w-full h-full rounded bg-muted/50 border border-border flex items-center justify-center">
      <svg viewBox="0 0 24 24" className="w-[62%] h-[62%] text-muted-foreground" aria-hidden="true">
        <line x1="8" y1="0" x2="8" y2="24" stroke="currentColor" strokeWidth="1" />
        <line x1="16" y1="0" x2="16" y2="24" stroke="currentColor" strokeWidth="1" />
        <line x1="0" y1="8" x2="24" y2="8" stroke="currentColor" strokeWidth="1" />
        <line x1="0" y1="16" x2="24" y2="16" stroke="currentColor" strokeWidth="1" />
      </svg>
    </div>
  ),
  blueprint: (
    <div className="w-full h-full rounded bg-blue-50 border border-blue-200 flex items-center justify-center">
      <svg viewBox="0 0 24 24" className="w-[62%] h-[62%] text-blue-400" aria-hidden="true">
        <line x1="8" y1="0" x2="8" y2="24" stroke="currentColor" strokeWidth="0.5" />
        <line x1="16" y1="0" x2="16" y2="24" stroke="currentColor" strokeWidth="0.5" />
        <line x1="0" y1="8" x2="24" y2="8" stroke="currentColor" strokeWidth="0.5" />
        <line x1="0" y1="16" x2="24" y2="16" stroke="currentColor" strokeWidth="0.5" />
        <line x1="12" y1="0" x2="12" y2="24" stroke="currentColor" strokeWidth="1" opacity="0.7" />
        <line x1="0" y1="12" x2="24" y2="12" stroke="currentColor" strokeWidth="1" opacity="0.7" />
      </svg>
    </div>
  ),
  isometric: (
    <div className="w-full h-full rounded bg-muted/50 border border-border flex items-center justify-center">
      <svg viewBox="0 0 24 24" className="w-[62%] h-[62%] text-muted-foreground" aria-hidden="true">
        <line x1="12" y1="2" x2="4" y2="14" stroke="currentColor" strokeWidth="0.75" />
        <line x1="12" y1="2" x2="20" y2="14" stroke="currentColor" strokeWidth="0.75" />
        <line x1="4" y1="14" x2="12" y2="22" stroke="currentColor" strokeWidth="0.75" />
        <line x1="20" y1="14" x2="12" y2="22" stroke="currentColor" strokeWidth="0.75" />
      </svg>
    </div>
  ),
  ruled: (
    <div className="w-full h-full rounded bg-muted/50 border border-border flex items-center justify-center">
      <svg viewBox="0 0 24 24" className="w-[62%] h-[62%] text-muted-foreground" aria-hidden="true">
        <line x1="0" y1="6" x2="24" y2="6" stroke="currentColor" strokeWidth="0.5" />
        <line x1="0" y1="12" x2="24" y2="12" stroke="currentColor" strokeWidth="0.5" />
        <line x1="0" y1="18" x2="24" y2="18" stroke="currentColor" strokeWidth="0.5" />
        <line x1="8" y1="0" x2="8" y2="24" stroke="currentColor" strokeWidth="1.5" />
      </svg>
    </div>
  ),
};
