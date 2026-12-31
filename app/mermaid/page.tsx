import type { Metadata } from 'next';
import { MermaidToNewBoard } from '@/features/dialogs/components/MermaidToNewBoard';
import { GuidePage, GuideSection } from '../guide-page';
import board from './board.webp';

export const metadata: Metadata = {
  title: 'Turn Mermaid into a diagram you can edit · Thinkix',
  description: 'Paste Mermaid, see the diagram and open it on a whiteboard, where you can move and change every shape.',
};

export default function Mermaid() {
  return (
    <GuidePage
      lead="Paste Mermaid, see the diagram, then open it as a new board. The boards you already have stay as they are."
      picture={{ src: board, alt: 'A flowchart made from Mermaid on a Thinkix board. One box is selected, with its style menu open above it.' }}
      title="Turn Mermaid into a diagram you can edit"
      top={<MermaidToNewBoard />}
    >
      <GuideSection title="What you can edit">
        <p className="text-muted-foreground">
          Flowchart, sequence, state, class, entity relationship and requirement diagrams become shapes and arrows. You can move them,
          restyle them and change their words. Every other type, such as a pie chart, comes in as one picture.
        </p>
      </GuideSection>
      <GuideSection title="Already on a board?">
        <p className="text-muted-foreground">
          Open the menu, then File, then Mermaid to board. The diagram goes on the board you have open.
        </p>
      </GuideSection>
    </GuidePage>
  );
}
