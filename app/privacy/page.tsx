import type { Metadata } from 'next';
import { SitePage } from '../site-page';
import { PRIVACY_TEXT } from './privacy-text';

export const metadata: Metadata = { title: 'Privacy · Thinkix' };

export default function Privacy() {
  return (
    <SitePage>
      <article className="mx-auto flex max-w-2xl flex-col gap-8">
        <h1 className="text-2xl font-semibold tracking-tight">Privacy</h1>
        {PRIVACY_TEXT.map(({ heading, paragraphs }) => (
          <section className="flex flex-col gap-2" key={heading}>
            <h2 className="font-semibold">{heading}</h2>
            {paragraphs.map((text) => (
              <p className="text-muted-foreground" key={text}>
                {text}
              </p>
            ))}
          </section>
        ))}
      </article>
    </SitePage>
  );
}
