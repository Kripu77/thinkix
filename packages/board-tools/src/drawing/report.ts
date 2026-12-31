import type { PlaitElement } from '@plait/core';
import { toHexString } from 'lib0/buffer';
import { digest } from 'lib0/hash/sha256';
import { encodeUtf8 } from 'lib0/string';
import { MAX_LINES, type DrawingParser } from 'thinkix-dsl';
import type { RunToolOutput } from '../result-types';
import { serializeWithPlace } from '../serializer';

const ID_HEX_DIGITS = 12;

export function createDrawingId(callId: string, key: string): string {
  const hash = toHexString(digest(encodeUtf8(`${callId}/${key}`)));
  return parseInt(hash.slice(0, ID_HEX_DIGITS), 16).toString(36);
}

function getTitle({ blocks }: DrawingParser): string | undefined {
  for (const block of blocks) {
    if (block.kind === 'title' || block.kind === 'frame') return block.text;
    if (block.kind === 'mind') return block.topics[0]?.text;
  }
}

export function reportDrawing(parser: DrawingParser, drawn: PlaitElement[], children: PlaitElement[]): RunToolOutput {
  if (drawn.length === 0) {
    const text = '[error] Nothing was drawn. Start with flow, sequence, mind or notes.';
    return { type: 'run-result', exitCode: 1, text, summary: 'Nothing was drawn' };
  }
  const lines = serializeWithPlace(drawn.filter(({ type }) => type !== 'arrow-line'), children);
  if (parser.isTooLong) lines.push(`[warning] Only the first ${MAX_LINES} lines were drawn.`);
  const title = getTitle(parser);
  const summary = title ? `Drew “${title}”` : 'Drew on the board';
  return { type: 'run-result', exitCode: 0, text: lines.join('\n'), summary, elementIds: drawn.map(({ id }) => id) };
}
