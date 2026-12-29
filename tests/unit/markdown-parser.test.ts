import { describe, it, expect } from 'vitest';
import type { MindElement } from '@plait/mind';
import { parseMarkdownToMindElement } from '@thinkix/plait-utils';

type Tree = [string, ...Tree[]];

function toTree(node: MindElement): Tree {
  const topic = node.data.topic as { children: Array<{ text: string }> };
  return [topic.children[0].text, ...node.children.map((child) => toTree(child as MindElement))];
}

describe('parseMarkdownToMindElement', () => {
  it.each(['', '   \n\n   ', 'just a paragraph'])('returns null for %j', (markdown) => {
    expect(parseMarkdownToMindElement(markdown)).toBeNull();
  });

  it.each<[string, string, Tree]>([
    ['a heading', '###   Topic   ', ['Topic']],
    ['a list without a heading', '- A\n- B', ['Mind Map', ['A'], ['B']]],
    ['several top headings', '## A\n## B', ['Mind Map', ['A'], ['B']]],
    ['nested headings', '# R\n## A\n### A1\n## B', ['R', ['A', ['A1']], ['B']]],
    [
      'a skipped heading level after a sibling with children',
      '# R\n## A\n### A1\n## B\n#### B1',
      ['R', ['A', ['A1']], ['B', ['B1']]],
    ],
    ['every bullet style', '# R\n- A\n* B\n\n+ C', ['R', ['A'], ['B'], ['C']]],
    ['numbered lists', '# R\n1. A\n   - A1\n2) B', ['R', ['A', ['A1']], ['B']]],
    [
      'lists of mixed depth',
      '# R\n- A\n  - A1\n- B\n  - B1\n    - B1a\n  - B2',
      ['R', ['A', ['A1']], ['B', ['B1', ['B1a']], ['B2']]],
    ],
    ['an indented list', '# R\n  - A\n  - B', ['R', ['A'], ['B']]],
    ['lists under their heading', '# R\n- A\n## B\n- B1', ['R', ['A'], ['B', ['B1']]]],
  ])('parses %s', (_, markdown, expected) => {
    expect(toTree(parseMarkdownToMindElement(markdown)!)).toEqual(expected);
  });

  it('marks the root so Plait renders it as a right-hand mind map', () => {
    expect(parseMarkdownToMindElement('# R\n- A')).toMatchObject({
      type: 'mindmap',
      isRoot: true,
      layout: 'right',
      children: [{ type: 'mind_child' }],
    });
  });
});
