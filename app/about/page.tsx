import type { Metadata } from 'next';
import { GithubLogoIcon } from '@phosphor-icons/react/ssr';
import { Button } from '@thinkix/ui/components/ui/button';
import { FeatureList } from '@/features/pro/FeatureList';
import { FREE_FEATURES } from '@/features/pro/included';
import { RoomLink } from '@/features/usage/RoomLink';
import { GITHUB_URL } from '@/shared/constants/links';
import { listReadyApps } from '../api/connectors/apps';
import { isMcpReady } from '../api/mcp/is-mcp-ready';
import { GuidePage, GuideSection } from '../guide-page';
import board from './board.webp';

export const metadata: Metadata = {
  title: 'About Thinkix, the open source AI whiteboard',
  description: 'What Thinkix does, what is free, what needs an account, and where to find the code.',
};

const ABILITIES = [
  ['Draw', 'Shapes, arrows, text, sticky notes, mind maps, pictures and freehand drawing, on a board with no edges.'],
  ['Ask', 'Describe a diagram and the assistant draws it on your board. It can also read, search and rearrange what is there.'],
  ['Share', 'Send a link and other people draw and comment with you. Anyone with the link can change the board.'],
  ['Present', 'Put frames around the parts of a board, then show them in order.'],
  ['Import and export', 'Start from a template, Mermaid or Markdown. Save a board as a file, or as an SVG, PNG or JPG picture.'],
];

export default function About() {
  const needsAccount = [
    'More messages to the assistant each month',
    ...(listReadyApps().length > 0 ? ['Letting the assistant use apps such as GitHub, Linear and Notion'] : []),
    ...(isMcpReady() ? ['Connecting your own agent, such as Claude Code, Codex or Cursor'] : []),
  ];

  return (
    <GuidePage
      lead="You and an assistant draw on the same infinite board. It runs in your browser, so there is nothing to install."
      picture={{ src: board, alt: 'A bakery order drawn as a flowchart, with the request that made it in the chat beside the board.' }}
      title="Thinkix is an open source AI whiteboard"
      top={
        <Button asChild className="justify-self-center" size="lg">
          <RoomLink>Open a board</RoomLink>
        </Button>
      }
    >
      <GuideSection title="What it does">
        <dl className="grid gap-3">
          {ABILITIES.map(([name, text]) => (
            <div className="grid gap-1 sm:grid-cols-[10rem_1fr]" key={name}>
              <dt className="font-medium">{name}</dt>
              <dd className="text-muted-foreground">{text}</dd>
            </div>
          ))}
        </dl>
      </GuideSection>
      <div className="grid gap-6 md:grid-cols-2">
        <GuideSection title="What is free">
          <FeatureList features={FREE_FEATURES} />
        </GuideSection>
        <GuideSection title="What needs an account">
          <FeatureList features={needsAccount} />
          <p className="text-muted-foreground">An account is free, and you sign in with GitHub or Google. You can draw, share and ask the assistant without an account.</p>
        </GuideSection>
      </div>
      <GuideSection title="The code is open">
        <p className="text-muted-foreground">
          Thinkix has the MIT licence. You can read the code, change it and run it on your own computer or server.
        </p>
        <Button asChild className="justify-self-start" size="lg" variant="outline">
          <a href={GITHUB_URL}>
            <GithubLogoIcon />
            Thinkix on GitHub
          </a>
        </Button>
      </GuideSection>
    </GuidePage>
  );
}
