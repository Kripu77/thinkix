import { Frame } from 'lucide-react';

export function LoadingLogo() {
  return (
    <div className="flex items-center gap-2 text-lg font-semibold tracking-tight">
      <Frame size={20} />
      <span className="shimmer-text">Thinkix</span>
    </div>
  );
}
