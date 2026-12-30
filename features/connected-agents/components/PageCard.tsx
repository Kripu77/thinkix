import type { ReactNode } from 'react';

export const PageCard = ({ top, title, children }: { top?: ReactNode; title: ReactNode; children: ReactNode }) => (
  <section className="mx-auto mt-6 grid max-w-sm gap-5 night-card rounded-xl p-6 text-card-foreground sm:mt-12">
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
