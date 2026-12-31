import { describe, expect, it } from 'vitest';
import { DrawingParser, ICONS, NODE_SHAPES, type GraphBlock } from 'thinkix-dsl';
import { STICKY_COLORS } from '@thinkix/shared';
import { toolSchemas } from '@thinkix/ai/tool-schemas';

describe('tool-schemas', () => {
  it('teaches a drawing that the board can read, with every shape and colour it knows', () => {
    const { description } = toolSchemas.draw;
    const example = description.slice(description.indexOf('# Checkout'), description.indexOf('\n- # is'));
    const parser = new DrawingParser();
    parser.read(example, true);

    expect(parser.blocks.map(({ kind }) => kind)).toEqual(['title', 'flow', 'sequence', 'mind', 'notes', 'frame', 'flow', 'frame', 'flow']);
    expect(Object.fromEntries((parser.blocks[1] as GraphBlock).nodes).db.fields).toHaveLength(2);
    expect((parser.blocks[1] as GraphBlock).nodes.get('web')).toMatchObject({ label: 'Web app', detail: 'Next.js', icon: 'desktop' });
    for (const word of [...NODE_SHAPES, ...ICONS, ...Object.keys(STICKY_COLORS)]) {
      if (word !== 'box') expect(description).toContain(`{${word}}`);
    }
  });
});
