import type { ReactNode } from 'react';

export const PageCard = ({ top, title, children }: { top?: ReactNode; title: ReactNode; children: ReactNode }) => (
  <section className="mx-auto mt-6 grid max-w-sm gap-5 night-card sm:mt-12">
    {top}
    <h1 className="text-xl font-semibold tracking-tight text-balance wrap-anywhere">{title}</h1>
    {children}
  </section>
);

export const Note = ({ children }: { children: ReactNode }) => (
  <p className="text-sm text-muted-foreground" role="status">
    {children}
  </p>
);

interface RowCardProps {
  icon: ReactNode;
  title: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}

export const RowCard = ({ icon, title, action, children }: RowCardProps) => (
  <section className="flex flex-wrap items-center gap-x-3 gap-y-4 night-card">
    <span className="self-start text-spark [&_svg]:size-5">{icon}</span>
    <div className="min-w-0 flex-1 basis-56 text-sm text-muted-foreground">
      <h2 className="flex items-center gap-2 text-base font-semibold text-foreground">{title}</h2>
      {children}
    </div>
    {action}
  </section>
);
