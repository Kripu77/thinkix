import { createLucideIcon } from 'lucide-react';

export const MindMapIcon = createLucideIcon('mind-map', [
  ['rect', { x: '2', y: '9', width: '7', height: '6', rx: '1.5', key: 'root' }],
  ['rect', { x: '15', y: '3', width: '7', height: '6', rx: '1.5', key: 'top' }],
  ['rect', { x: '15', y: '15', width: '7', height: '6', rx: '1.5', key: 'bottom' }],
  ['path', { d: 'M9 12h1a2 2 0 0 0 2-2V8a2 2 0 0 1 2-2h1', key: 'to-top' }],
  ['path', { d: 'M9 12h1a2 2 0 0 1 2 2v2a2 2 0 0 0 2 2h1', key: 'to-bottom' }],
]);

export const LaserBeamIcon = createLucideIcon('laser-beam', [
  ['circle', { cx: '6', cy: '18', r: '3', key: 'source' }],
  ['path', { d: 'm8.2 15.8 7.3-7.3', key: 'beam' }],
  ['path', { d: 'M18 2v3', key: 'ray-up' }],
  ['path', { d: 'M19 6h3', key: 'ray-right' }],
  ['path', { d: 'M13 4l1.5 1.5', key: 'ray-left' }],
  ['path', { d: 'M18.5 9.5 20 11', key: 'ray-down' }],
]);

export const ParallelogramIcon = createLucideIcon('parallelogram', [
  ['path', { d: 'M8 5h13l-5 14H3z', key: 'outline' }],
]);

export const TrapezoidIcon = createLucideIcon('trapezoid', [
  ['path', { d: 'M7 5h10l5 14H2z', key: 'outline' }],
]);

export function SolidLineIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <line x1="3" y1="12" x2="21" y2="12" />
    </svg>
  );
}

export function DashedLineIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <line x1="3" y1="12" x2="21" y2="12" strokeDasharray="6 3" />
    </svg>
  );
}

export function DottedLineIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <line x1="3" y1="12" x2="21" y2="12" strokeDasharray="2 4" />
    </svg>
  );
}

export function StraightArrowIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <line x1="5" y1="19" x2="19" y2="5" />
    </svg>
  );
}

export function CurvedArrowIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M5 19 Q 12 5, 19 19" />
    </svg>
  );
}

export function ElbowArrowIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M5 19 L 5 12 L 19 12 L 19 5" />
    </svg>
  );
}

export function StartArrowIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <polyline points="12 5, 5 12, 12 19" />
      <line x1="5" y1="12" x2="19" y2="12" />
    </svg>
  );
}

export function SolidFillIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="1">
      <rect x="4" y="4" width="16" height="16" rx="2" />
    </svg>
  );
}

export function HachureFillIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
      <rect x="4" y="4" width="16" height="16" rx="2" />
      <line x1="4" y1="20" x2="20" y2="4" />
      <line x1="8" y1="20" x2="20" y2="8" />
      <line x1="12" y1="20" x2="20" y2="12" />
      <line x1="16" y1="20" x2="20" y2="16" />
      <line x1="4" y1="16" x2="8" y2="20" />
      <line x1="4" y1="12" x2="12" y2="20" />
      <line x1="4" y1="8" x2="16" y2="20" />
    </svg>
  );
}

export function ZigzagFillIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
      <rect x="4" y="4" width="16" height="16" rx="2" />
      <path d="M4 8 L6 6 L8 8 L10 6 L12 8 L14 6 L16 8 L18 6 L20 8" />
      <path d="M4 13 L6 11 L8 13 L10 11 L12 13 L14 11 L16 13 L18 11 L20 13" />
      <path d="M4 18 L6 16 L8 18 L10 16 L12 18 L14 16 L16 18 L18 16 L20 18" />
    </svg>
  );
}

export function CrossHatchFillIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
      <rect x="4" y="4" width="16" height="16" rx="2" />
      <line x1="4" y1="20" x2="20" y2="4" />
      <line x1="8" y1="20" x2="20" y2="8" />
      <line x1="12" y1="20" x2="20" y2="12" />
      <line x1="16" y1="20" x2="20" y2="16" />
      <line x1="4" y1="16" x2="16" y2="4" />
      <line x1="4" y1="12" x2="12" y2="4" />
      <line x1="4" y1="8" x2="8" y2="4" />
      <line x1="4" y1="4" x2="20" y2="20" />
      <line x1="8" y1="4" x2="20" y2="16" />
      <line x1="12" y1="4" x2="20" y2="12" />
      <line x1="16" y1="4" x2="20" y2="8" />
    </svg>
  );
}

export function DotsFillIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" stroke="none">
      <rect x="4" y="4" width="16" height="16" rx="2" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="8" cy="8" r="1.5" />
      <circle cx="12" cy="8" r="1.5" />
      <circle cx="16" cy="8" r="1.5" />
      <circle cx="8" cy="12" r="1.5" />
      <circle cx="12" cy="12" r="1.5" />
      <circle cx="16" cy="12" r="1.5" />
      <circle cx="8" cy="16" r="1.5" />
      <circle cx="12" cy="16" r="1.5" />
      <circle cx="16" cy="16" r="1.5" />
    </svg>
  );
}

export function DashedFillIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
      <rect x="4" y="4" width="16" height="16" rx="2" />
      <line x1="4" y1="8" x2="20" y2="8" strokeDasharray="3 2" />
      <line x1="4" y1="12" x2="20" y2="12" strokeDasharray="3 2" />
      <line x1="4" y1="16" x2="20" y2="16" strokeDasharray="3 2" />
    </svg>
  );
}
