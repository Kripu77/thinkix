# Testing

```bash
bun run test:run        # Vitest once; add a path or -t "name" for one test
bun run test            # Vitest, watching
bun run test:coverage   # Vitest with a report in coverage/
bun run test:e2e        # Playwright against a production build on :3100
```

Never run `bun test`: it starts Bun's own runner, which this project does not configure.

## Where a test goes

| Path | What it covers |
| --- | --- |
| `tests/unit`, `packages/*/tests` and `*.test.ts` beside the code | Functions, called through their module's public exports. |
| `tests/components`, `tests/integration` | React components and hooks, in happy-dom. |
| `tests/e2e` | What a person does in a real browser: drawing, saving, sharing, the assistant. |

Add a test only when you can name the bug it catches and no other test catches it. Check that it fails when that bug is put in the code.

## Global mocks

`tests/__mocks__/setup.mts` replaces what happy-dom cannot run, and nothing else: the canvas context, `browser-fs-access`, `fetch`, the `@plait-board/react-board` hooks, and `toSvgData` and `getSelectedElements` from `@plait/core`. To use the real one in a file, call `vi.unmock`.

## Browser test helpers

- `e2e/utils.ts`: open a board, pick a tool, draw, and read what is saved.
- `e2e/helpers/agent-stream.ts`: answers as the assistant, so no test calls a model.
- `e2e/helpers/liveblocks.ts`: a room for one page, with comments.
- `e2e/helpers/shared-room.ts`: a room that passes edits between the pages that join it.
- `e2e/fixtures/saved-by-main.json`: a database written by the release before chats and shared rooms. Never regenerate it: it proves old boards still open.

Wait with `expect.poll` or a locator assertion, never a fixed time.

## Coverage

The report leaves out `app`, `features` and `packages/storage/lib` (see `vitest.config.mts`), so it says little about the product as a whole. No threshold is enforced.
