import type { ReactNode } from 'react';
import Image, { type StaticImageData } from 'next/image';
import { SitePage } from './site-page';

interface GuidePageProps {
  title: string;
  lead: string;
  top: ReactNode;
  picture: { src: StaticImageData; alt: string };
  children: ReactNode;
}

export const GuideSection = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="grid content-start gap-3 page-card sm:p-8">
    <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
    {children}
  </section>
);

export function GuidePage({ title, lead, top, picture, children }: GuidePageProps) {
  return (
    <SitePage>
      <article className="mx-auto grid max-w-4xl gap-6 sm:pt-8">
        <header className="mb-4 grid justify-items-center gap-3 text-center">
          <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">{title}</h1>
          <p className="max-w-xl text-balance text-muted-foreground">{lead}</p>
        </header>
        {top}
        <Image
          alt={picture.alt}
          className="h-auto w-full rounded-xl shadow-float"
          placeholder="blur"
          sizes="(min-width: 56rem) 56rem, 100vw"
          src={picture.src}
        />
        {children}
      </article>
    </SitePage>
  );
}
