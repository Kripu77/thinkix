import { Linter } from 'eslint';
import { expect, test } from 'vitest';
import { noSlopComments } from '../../scripts/no-slop-comments.mjs';

const lint = (code: string) =>
  new Linter()
    .verify(code, { plugins: { thinkix: { rules: { slop: noSlopComments } } }, rules: { 'thinkix/slop': 'error' } })
    .map(({ messageId, line }) => [messageId, line]);

test.each([
  ['one short line', '// Liveblocks never sends undefined.\nrun();', []],
  ['directives', '/// <reference types="node" />\n// @ts-expect-error untyped\nrun();', []],
  ['text that only looks like a comment', 'const url = "https://a.b/* c */";', []],
  ['a doc block', '/** Runs. */\nrun();', [['block', 1]]],
  ['a comment after code', 'run(); /* now */', [['block', 1]]],
  ['a second line', '// One.\n// Two.\nrun();', [['stacked', 2]]],
  ['a long line', `// ${'a'.repeat(81)}\nrun();`, [['long', 1]]],
  ['a fourth comment', '// 1\na();\n// 2\nb();\n// 3\nc();\n// 4\nd();', [['many', 7]]],
])('%s', (_name, code, expected) => {
  expect(lint(code)).toEqual(expected);
});
