import { Suspense, type ReactNode } from 'react';
import { CheckIcon, GithubLogoIcon, HeartIcon } from '@phosphor-icons/react/ssr';
import { Button } from '@thinkix/ui/components/ui/button';
import { SPONSORS_URL } from '@/shared/constants/links';
import { BoardLink } from './BoardLink';
import { MONTHLY_MESSAGES } from './monthly-messages';

const INCLUDED = [
  'Every drawing tool, frames and present mode',
  'Live editing and comments with a link',
  `About ${MONTHLY_MESSAGES.guest} messages a month to the assistant, or ${MONTHLY_MESSAGES.free} with an account`,
  'All Thinkix templates',
  'Boards and chats kept in your browser',
  'Export to PNG, SVG and .thinkix',
];

export function PricingPage({ account }: { account?: ReactNode }) {
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-10 sm:pt-8">
      <header className="flex flex-col gap-3 text-center">
        <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
          Everything is free while we build
        </h1>
        <p className="text-muted-foreground">No card, no trial clock. Tell us what is missing.</p>
      </header>

      <section className="grid items-center gap-8 rounded-xl bg-card p-6 text-card-foreground shadow-float sm:p-8 md:grid-cols-[2fr_3fr]">
        <div className="flex flex-col gap-2">
          <p className="mb-2 flex items-center gap-2.5 text-sm text-muted-foreground">
            <b className="text-4xl font-semibold tracking-tight text-foreground">$0</b>
            for everyone
          </p>
          <Suspense>
            <Button asChild size="lg">
              <BoardLink>Open a board</BoardLink>
            </Button>
          </Suspense>
          {account}
          <p className="mt-1 text-sm text-muted-foreground">
            No account needed. Sign in only if you want more messages.
          </p>
        </div>
        <ul className="flex flex-col gap-3">
          {INCLUDED.map((text) => (
            <li className="flex gap-2.5" key={text}>
              <CheckIcon className="mt-0.5 size-4.5 shrink-0 text-spark" />
              {text}
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border p-6">
        <div className="flex-1 basis-72">
          <h2 className="flex items-center gap-2 font-semibold">
            <HeartIcon className="size-4.5 text-spark" />
            Just want to support it?
          </h2>
          <p className="text-muted-foreground">
            Thinkix is open source and built by one person. Sponsor it on GitHub.
          </p>
        </div>
        <Button asChild size="lg" variant="outline">
          <a href={SPONSORS_URL} rel="noreferrer" target="_blank">
            <GithubLogoIcon />
            Sponsor on GitHub
          </a>
        </Button>
      </section>
    </div>
  );
}
