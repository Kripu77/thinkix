import { Suspense } from 'react';
import { Button } from '@thinkix/ui/components/ui/button';
import { BoardLink } from '@/features/usage/BoardLink';
import { SponsorStrip } from '@/features/usage/SponsorStrip';
import { PlanCards } from './PlanCards';

const QUESTIONS = [
  ['What happens when I run out?', 'The assistant rests until your month starts again. Drawing, sharing, presenting and exporting keep working.'],
  ['Will I be charged for going over?', 'No. There are no extra charges, ever.'],
  [
    'Where are my boards on Free?',
    'In your browser, and nowhere else. Clearing its data deletes them, and Safari can do that by itself after a week without a visit. Download a copy of anything that matters.',
  ],
  ['What if I cancel?', 'You keep Pro until the end of what you paid for. Then you are back on Free, and nothing is deleted.'],
  ['Can I run Thinkix myself?', 'Yes. The code is open source under the MIT licence. Bring your own Claude key.'],
];

export function ProPricingPage({ modelName }: { modelName: string }) {
  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-12 sm:pt-8">
      <header className="flex flex-col gap-3 text-center">
        <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
          Free in your browser.{' '}
          <span className="relative inline-block">
            Pro
            <svg aria-hidden className="absolute -inset-x-1 -bottom-2 h-3 w-[calc(100%+8px)] fill-none stroke-spark" preserveAspectRatio="none" viewBox="0 0 100 14">
              <path d="M3 8.5C22 4 58 2.6 96 5.2 70 5.6 44 7.4 24 11.2" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.6" vectorEffect="non-scaling-stroke" />
            </svg>
          </span>{' '}
          when you need more.
        </h1>
        <p className="text-muted-foreground">Draw, present and share for nothing.</p>
      </header>

      <PlanCards
        openBoard={
          <Suspense>
            <Button asChild size="lg" variant="outline">
              <BoardLink>Open a board</BoardLink>
            </Button>
          </Suspense>
        }
      />

      <section aria-label="Questions" className="grid gap-x-10 gap-y-6 page-card sm:p-8 md:grid-cols-2">
        {QUESTIONS.map(([question, answer]) => (
          <div key={question}>
            <h2 className="font-semibold">{question}</h2>
            <p className="text-muted-foreground">{answer}</p>
          </div>
        ))}
        <p className="text-sm text-muted-foreground md:col-span-2">
          Message counts are for {modelName}, the model Thinkix uses now. Long chats and web searches use more.
        </p>
      </section>

      <SponsorStrip>From US$2 a month, or once. At US$5 a month you also get Pro.</SponsorStrip>
    </div>
  );
}
