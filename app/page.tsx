import type { Metadata } from 'next';
import { SITE_URL } from '@/shared/constants/links';
import { HomeBoard } from './home-board';
import { listPublicPages } from './public-pages';

export const metadata: Metadata = {
  title: 'Thinkix: open source AI whiteboard for diagrams',
  description:
    'Draw diagrams, mind maps and sketches on an infinite board, or ask the assistant to draw them. Free, and no account needed.',
};

const SITE_NAME = JSON.stringify({
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  name: 'Thinkix',
  url: `${SITE_URL}/`,
});

export default function HomePage() {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: SITE_NAME }} type="application/ld+json" />
      <noscript>
        <div className="mx-auto grid max-w-2xl gap-4 p-6">
          <h1 className="text-2xl font-semibold tracking-tight">Thinkix is an open source AI whiteboard</h1>
          <p>You draw diagrams, mind maps and sketches on an infinite board, alone or with other people.</p>
          <p>The assistant draws on the same board when you describe what you need.</p>
          <nav className="flex flex-wrap gap-4 underline">
            {listPublicPages().map(({ path, name }) => (
              <a href={path} key={path}>
                {name}
              </a>
            ))}
          </nav>
        </div>
      </noscript>
      <HomeBoard />
    </>
  );
}
