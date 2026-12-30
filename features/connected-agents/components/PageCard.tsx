import type { ReactNode } from 'react';

export const PageCard = ({ title, children }: { title: ReactNode; children: ReactNode }) => (
  <section className="mx-auto mt-6 grid max-w-md gap-5 rounded-xl border bg-card p-6 text-card-foreground sm:mt-12">
    <h1 className="text-xl font-semibold tracking-tight text-balance wrap-anywhere">{title}</h1>
    {children}
  </section>
);

export const Note = ({ children }: { children: ReactNode }) => (
  <p className="text-sm text-muted-foreground" role="status">
    {children}
  </p>
);
