# Thinkix

Thinkix is an AI-native infinite canvas for visual thinking. You can sketch, map ideas, build diagrams, and then ask an agent to inspect the board, create new structures, or edit what is already on the canvas.

![thinkix-demo](https://github.com/user-attachments/assets/58deb4f4-9a7b-4423-8cc5-91da88afe3a9)

## Why Thinkix

Most whiteboards stop at drawing, and most AI tools stop at chat. Thinkix combines both:

- AI can read the active board state
- AI can create diagrams directly on the canvas
- AI can modify existing board content with board-aware tools
- Humans and AI work in the same visual space instead of separate tabs

## Current Capabilities

- Infinite canvas with pan, zoom, selection, and history
- Mind maps, freehand drawing, shapes, arrows, text, sticky notes, and images
- Multiple boards with local persistence
- Live collaboration with Liveblocks
- An assistant that runs on Claude (Haiku 5.5)
- Drawings that appear on the board line by line while the assistant is still writing them
- Agent tools for board inspection, search, creation, patching, selection, and layout-aware inserts
- Mermaid and markdown-to-mindmap flows that insert directly onto the board
- Import/export for `.thinkix`, SVG, PNG, and JPG

## Signature Workflows

Try one of these first:

- Turn rough notes into a mind map
- Generate a system design diagram from a prompt
- Ask the agent to inspect an existing board and restructure it
- Research a topic and map the findings onto the canvas

The agent pane opens with `Cmd/Ctrl + J`.

## Quick Start

### Prerequisites

- [Bun](https://bun.sh)

### Install

```bash
bun install
```

### Configure Environment

Copy the template if you want server-backed AI, collaboration, analytics, or web search:

```bash
cp .env.example .env.local
```

### Run Redis Locally (Optional)

With Docker, you can test request limits and replies that survive a reload:

```bash
docker compose up -d   # start
docker compose down    # stop, and clear the counts
```

Then set these in `.env.local`:

```bash
KV_REST_API_URL=http://localhost:8079
KV_REST_API_TOKEN=local-only
```

Once they are set, the assistant needs Redis running. Remove them to work without it.

### Run the App

```bash
bun dev
```

Open [http://localhost:3000](http://localhost:3000).

## Environment Variables

### AI

| Variable | Purpose |
| --- | --- |
| `ANTHROPIC_API_KEY` | Turns on the assistant. Read only on the server, never sent to the browser. |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | Upstash Redis store that counts assistant requests. The Upstash integration on the Vercel Marketplace sets both. `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` work too. |

The assistant has no login, so each visitor gets 40 requests a day. A request is one message; the pane shows how many are left, and they come back at midnight UTC. Answering one usually takes 2 to 5 steps, which have their own limits: 60 per visitor and 180 per network address every 10 minutes, 200 a day per visitor, and 1,000 a day for the whole site. A visitor is remembered by the cookie `VISITOR_SECRET` signs. A production build refuses every request when that secret or the store is missing, or the store does not answer. `bun dev` runs without either, and nothing is limited until a store is set.

The address comes from the `x-forwarded-for` header, which Vercel sets itself. On another host, make sure your proxy overwrites it.

### Collaboration

| Variable | Purpose |
| --- | --- |
| `LIVEBLOCKS_SECRET_KEY` | Required for collaboration auth |
| `VISITOR_SECRET` | Signs the cookie that remembers a visitor. Production needs one of at least 32 characters (`openssl rand -base64 32`); changing it gives everyone a new identity |

### Search

| Variable | Purpose |
| --- | --- |
| `EXA_API_KEY` | Enables server-side web search for the agent |

### Analytics

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_POSTHOG_KEY` | Optional PostHog project key |

## Example Prompts

- `Create a system design diagram for a ride-sharing app and highlight the real-time components.`
- `Inspect this board and turn the current notes into a cleaner decision tree.`
- `Research the top technology trends for 2026 and build a visual map with relationships.`
- `Create a mind map from these rough product launch notes.`

## Scripts

```bash
bun dev
bun run build
bun start
bun run lint
bun run typecheck
bun run test:run
bun run test:e2e
```

## Testing

Thinkix uses:

- Vitest for unit, component, and integration coverage
- Playwright for end-to-end coverage

Run the core validation set:

```bash
bun run lint
bun run typecheck
bun run test:run
bun run test:e2e
```

## Architecture Overview

### App Surface

- `app/page.tsx` loads the board and its room, and `app/board-layout.tsx` lays out the canvas, the bars and the assistant
- `app/api/agent` streams AI responses and tool calls
- `app/api/collaboration/auth` handles collaboration auth

### Feature Modules

- `features/board/` contains the Plait canvas, plugins, board utilities, and insertion logic
- `features/agent/` contains the agent pane, tool rendering, tool execution, and serializer
- `features/toolbar/` contains app, zoom, selection, and board toolbar controls
- `features/dialogs/` contains import/transform flows such as Mermaid and markdown-to-mindmap

### Workspace Packages

- `@thinkix/ai` for models, prompts, and tool schemas
- `thinkix-dsl` for the board language: the streaming parser and the guide the model reads
- `@thinkix/storage` for IndexedDB-backed board persistence
- `@thinkix/file-utils` for import/export flows
- `@thinkix/plait-utils` for board helpers
- `@thinkix/ui` for shared UI primitives
- `@thinkix/collaboration` for collaboration support

## Project Structure

```text
thinkix/
├── app/
│   ├── api/
│   │   ├── agent/
│   │   └── collaboration/
│   ├── globals.css
│   └── page.tsx
├── features/
│   ├── agent/
│   ├── board/
│   ├── dialogs/
│   ├── storage/
│   └── toolbar/
├── packages/
│   ├── ai/
│   ├── collaboration/
│   ├── file-utils/
│   ├── mermaid-to-thinkix/
│   ├── plait-utils/
│   ├── shared/
│   ├── storage/
│   ├── thinkix-dsl/
│   └── ui/
└── tests/
```

## Known Limitations

- The agent is optimized around supported board tools and diagram workflows, not arbitrary code execution.
- Collaboration requires Liveblocks configuration.
- Web search requires `EXA_API_KEY`.
- Thinkix is still in active product iteration, so some UI flows may continue to evolve quickly.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## Security

See [SECURITY.md](SECURITY.md).

## Support Thinkix

Thinkix is free and open source. [Sponsors](https://github.com/sponsors/Kripu77) help pay for hosting and the AI everyone uses for free.

## License

[MIT](LICENSE)
