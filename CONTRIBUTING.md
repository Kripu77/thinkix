# Contributing to Thinkix

Thanks for contributing. Thinkix is an AI-native whiteboard, and we want the repo to stay approachable for both product-focused contributors and deep technical contributors.

## Ground Rules

- Keep changes focused. A tight PR is easier to review and ship.
- Prefer improving an existing pattern over introducing a second pattern.
- Match the existing product language and visual style unless the change is intentionally redesigning that area.

## Local Setup

1. Install [Bun](https://bun.sh) and [Node.js](https://nodejs.org) 22.13 or later.
2. Install dependencies:

   ```bash
   bun install
   ```

3. If you need the assistant, shared boards, sign-in or connected apps, set them up with [docs/self-hosting.md](docs/self-hosting.md).

4. Start the app:

   ```bash
   bun dev
   ```

Open [http://localhost:3000](http://localhost:3000).

## Useful Commands

```bash
bun dev
bun run build
bun run lint
bun run typecheck
bun run test:run
bun run test:e2e
```

[AGENTS.md](AGENTS.md) says where things live and which rules are easy to break.

## Recording the Demo

The GIF in the README is recorded from the real app, so record it again when the app looks different. You need:

- [ffmpeg](https://ffmpeg.org)
- Playwright's Chromium: `bunx playwright install chromium`
- The app running with `LIVEBLOCKS_SECRET_KEY` set

```bash
bun run demo
```

It writes over `.github/assets/thinkix-demo.gif`, and saves a video in `test-results/`. Set `DEMO_URL` if the app is not on port 3000.

## Working on the Agent

The AI pane lives under `features/agent/` and uses:

- `app/api/agent` for streaming responses
- `features/agent/tools/` for board inspection and mutation commands
- `packages/thinkix-dsl` for the board language: `parser.ts` reads it as it arrives
- `features/agent/drawing/` for placing it: `layout.ts` lays it out and `board-drawing.ts` puts it on the board

The model learns the board language from the `draw` tool description in `packages/ai/src/tool-schemas.ts`. Change the two together.

## Testing Expectations

Before opening a PR, run:

```bash
bun run lint
bun run typecheck
bun run test:run
bun run test:e2e
```

For doc-only changes, you can skip the heavier suite, but mention that in the PR description.

## PR Guidelines

- Explain the user-facing outcome first.
- Call out any risks, follow-up work, or known gaps.
- Include screenshots or short recordings for visible UI changes when possible.
- Add or update tests when behavior changes.

## Reporting Bugs and Discussing Ideas

- Use GitHub Issues for reproducible bugs and focused feature requests.
- Use Discussions, if enabled for the repository, for broader product ideas and workflow questions.
- For security issues, follow [SECURITY.md](SECURITY.md) and avoid public disclosure first.
