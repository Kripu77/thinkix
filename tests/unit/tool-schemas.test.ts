import { describe, expect, it } from 'vitest';
import { DrawingParser, ICONS, NODE_SHAPES, type GraphBlock } from 'thinkix-dsl';
import { STICKY_COLORS } from '@/shared/constants';
import { toolSchemas } from '@thinkix/ai/tool-schemas';

describe('tool-schemas', () => {
  it('exports the shipped agent tools', () => {
    expect(Object.keys(toolSchemas)).toEqual(['draw', 'run', 'web_search', 'ask']);
  });

  it('validates run(command=...) input', () => {
    expect(toolSchemas.run.parameters.safeParse({ command: 'ls' }).success).toBe(true);
    expect(toolSchemas.run.parameters.safeParse({}).success).toBe(false);
  });

  it('validates web_search input', () => {
    expect(
      toolSchemas.web_search.parameters.safeParse({ query: 'distributed systems' }).success,
    ).toBe(true);
    expect(
      toolSchemas.web_search.parameters.safeParse({
        query: 'distributed systems',
        numResults: 5,
      }).success,
    ).toBe(true);
    expect(
      toolSchemas.web_search.parameters.safeParse({
        query: 'distributed systems',
        numResults: 11,
      }).success,
    ).toBe(false);
  });

  it('teaches a drawing that the board can read, with every shape and colour it knows', () => {
    const { description } = toolSchemas.draw;
    const example = description.slice(description.indexOf('# Checkout'), description.indexOf('\n- # is'));
    const parser = new DrawingParser();
    parser.read(example, true);

    expect(parser.blocks.map(({ kind }) => kind)).toEqual(['title', 'flow', 'sequence', 'mind', 'notes']);
    expect(Object.fromEntries((parser.blocks[1] as GraphBlock).nodes).db.fields).toHaveLength(2);
    expect((parser.blocks[1] as GraphBlock).nodes.get('web')).toMatchObject({ label: 'Web app', detail: 'Next.js', icon: 'desktop' });
    for (const word of [...NODE_SHAPES, ...ICONS, ...Object.keys(STICKY_COLORS)]) {
      if (word !== 'box') expect(description).toContain(`{${word}}`);
    }
  });

  it('describes the stricter command contract', () => {
    expect(toolSchemas.run.description).toContain('not a general Unix shell');
    expect(toolSchemas.run.description).toContain('trust returned ids');
    expect(toolSchemas.run.description).toContain('do not use pipes');
    expect(toolSchemas.web_search.description).toContain('fresh or external information');
  });
});
