import { describe, expect, it } from 'vitest';
import { StrokeProcessor } from '@/features/board/plugins/scribble/stroke-processor';

describe('StrokeProcessor', () => {
  it('pulls a jittery point towards the stroke, less so under heavy pressure', () => {
    const jitterAt = (pressure: number) => {
      const processor = new StrokeProcessor();
      processor.addPoint([0, 0], { pressure, timestamp: 0 });
      processor.addPoint([10, 0], { pressure, timestamp: 16 });
      return processor.addPoint([20, 10], { pressure, timestamp: 32 })![1];
    };

    expect(jitterAt(0.1)).toBeLessThan(jitterAt(1));
    expect(jitterAt(1)).toBeLessThan(10);
  });

  it('drops events that are too close in time or place, and starts afresh after reset', () => {
    const processor = new StrokeProcessor();
    expect(processor.addPoint([0, 0], { timestamp: 0 })).toEqual([0, 0]);
    expect(processor.addPoint([50, 0], { timestamp: 1 })).toBeNull();
    expect(processor.addPoint([50, 0], { timestamp: 10 })).not.toBeNull();
    expect(processor.addPoint([50, 0], { timestamp: 30 })).toBeNull();
    expect(processor.addPoint([50, 0], { timestamp: 50 })).not.toBeNull();

    processor.reset();
    expect(processor.addPoint([7, 7], { timestamp: 51 })).toEqual([7, 7]);
  });
});
