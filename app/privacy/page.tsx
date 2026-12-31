import type { Metadata } from 'next';
import { SitePage } from '../site-page';
import { PRIVACY_TEXT, SUBPROCESSORS } from './privacy-text';

export const metadata: Metadata = {
  title: 'Privacy · Thinkix',
  description: 'What Thinkix keeps in your browser, what reaches our servers, and which companies handle data for us.',
};

export default function Privacy() {
  return (
    <SitePage>
      <article className="mx-auto flex max-w-2xl flex-col gap-8 page-card sm:p-8">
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
        <section className="flex flex-col gap-2">
          <h2 className="font-semibold">Subprocessors</h2>
          <p className="text-muted-foreground">
            These companies handle data for us, and may do so outside your country. Each name opens its privacy policy.
          </p>
          <dl className="divide-y">
            {SUBPROCESSORS.map(({ name, gets, policy }) => (
              <div className="grid gap-1 py-3 sm:grid-cols-[8rem_1fr]" key={name}>
                <dt>
                  <a className="font-medium underline" href={policy} rel="noreferrer" target="_blank">
                    {name}
                  </a>
                </dt>
                <dd className="text-muted-foreground">{gets}</dd>
              </div>
            ))}
          </dl>
        </section>
      </article>
    </SitePage>
  );
}
