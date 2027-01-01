import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CodingAgentSteps } from '@/features/connected-agents/components/SetupSteps';
import { isMcpReady } from '../api/mcp/is-mcp-ready';
import { isProOpen } from '../api/plan/is-pro-open';
import { GuidePage, GuideSection } from '../guide-page';
import dialog from './board.webp';

export const metadata: Metadata = {
  title: 'A whiteboard for Claude Code, Codex and Cursor · Thinkix',
  description: 'Connect your coding agent to Thinkix over MCP, so it can read, draw on and edit the boards you share.',
};

export default function Agents() {
  if (!isMcpReady()) notFound();
  return (
    <GuidePage
      lead="Connect your coding agent over MCP. It can draw diagrams on your boards, edit them, start from a template, answer comments and add pictures."
      picture={{ src: dialog, alt: 'The Connect an agent window open over a flowchart, with the two commands for Claude Code.' }}
      title="A whiteboard for Claude Code, Codex and Cursor"
      top={
        <GuideSection title="Connect it">
          <div className="grid gap-6">
            <CodingAgentSteps />
          </div>
          <p className="text-muted-foreground">
            Your browser then opens Thinkix. Sign in with GitHub or Google, check what the agent may do, and press Connect. The same
            steps, and those for other agents, are in the board’s menu under Connect an agent.
          </p>
        </GuideSection>
      }
    >
      <div className="grid gap-6 md:grid-cols-2">
        <GuideSection title="Boards it can use">
          <ul className="grid list-disc gap-2 pl-5 text-muted-foreground">
            <li>Every board you share, now or later, up to 100. It sees their comments and pictures too.</li>
            <li>New boards it makes for you.</li>
            {isProOpen() && <li>Every private board you sync on Pro, but not the comments on it.</li>}
          </ul>
        </GuideSection>
        <GuideSection title="Boards it can’t use">
          <ul className="grid list-disc gap-2 pl-5 text-muted-foreground">
            <li>Boards that are only in your browser.</li>
            <li>Boards other people shared with you.</li>
          </ul>
        </GuideSection>
      </div>
      <GuideSection title="You stay in control">
        <p className="text-muted-foreground">
          Anyone on a shared board can undo an agent’s last change for 24 hours. You can disconnect an agent at any time in Plan and
          usage. Anyone who can edit a shared board can write text your agent will read, so share the link with people you trust.
        </p>
      </GuideSection>
    </GuidePage>
  );
}
