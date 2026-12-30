# Thinkix

Thinkix is an infinite whiteboard where you and an AI assistant draw on the same board.

**[Open Thinkix](https://www.thinkix.app)**

![The assistant draws an order tracking diagram from one sentence. A second person moves a box and leaves a comment. A trip plan template joins the board, then three frames are presented with a laser pointer.](.github/assets/thinkix-demo.gif)

## What people use it for

- **Planning.** Lay out a week, a trip, a project kickoff or a content plan.
- **Workshops.** Collect ideas on sticky notes, group them, and run a team retro on a shared board.
- **Teaching.** Turn an outline into a mind map, then present it one frame at a time.
- **System design.** Describe a system in a sentence, then edit the diagram the assistant draws.

## What you can do

### Draw

The board has shapes, arrows, text, sticky notes, mind maps, images and freehand drawing. Boards save in your browser as you work, and you can keep as many as you like.

### Ask the assistant

Press `Cmd/Ctrl + J` and describe a diagram. It appears on the board line by line while the assistant is still writing it.

The assistant can read, search, edit and rearrange the board. It can start from a template. It can look at an image on the board when you ask about it. It can search the web when the server has an `EXA_API_KEY`. It runs on Claude Haiku 5.5.

Select part of the board to ask about only that part. In browsers with speech recognition, you can dictate a message.

Some prompts to try:

- `Create a system design diagram for a ride-sharing app and highlight the real-time components.`
- `Turn the notes on this board into a decision tree.`
- `Make a mind map from these product launch notes.`

### Start from a template

There are 21 templates in six groups: Ideas, Team, Business, Study, Home and Engineering. Eight of them have a Simple and a Full version. The Simple brainstorm is a set of grouped notes with dots to vote. The Full one is a 50 minute workshop. Open the templates from the main menu, or from the button on an empty board.

### Present with frames

Draw a frame around each part of the board, then press Present. Thinkix shows the frames in order. You can point with the laser and show or hide comments. On a shared board, other people can follow your screen as you present.

### Work together

Send a link, and other people can edit the board with you. You see their cursors move. Anyone on the board can pin a comment, reply and resolve it. Comments also work on a board you have not shared, and other people see them once you share it.

### Connect your own agent

Claude Code, Codex, Cursor and other agents that support MCP can read, draw on and edit your shared boards, start from a template, answer comments and add pictures. Open **Connect an agent** in the menu and follow the steps for yours. Then press **Connect**. It can use every board you share, now or later, and make new ones. On Pro, it can use your synced private boards too. Boards that are only in your browser stay out of reach. Anyone on the board can undo an agent's last change for 24 hours.

### Use it on a phone

On a small screen the tools move into bars at the top and bottom. The assistant and the templates open over the board.

### Import and export

Paste Mermaid to get an editable diagram, or Markdown to get a mind map. Save a board as a `.thinkix` file, or export it as SVG, PNG or JPG.

## Shortcuts

| Key | Action |
| --- | --- |
| `Cmd/Ctrl + J` | Open the assistant |
| `Cmd/Ctrl + Enter` | Present |
| `V` `H` | Select, pan |
| `R` `O` `D` | Rectangle, ellipse, diamond |
| `A` `P` `E` | Arrow, freehand, eraser |
| `T` `N` `M` `I` | Text, sticky note, mind map, image |
| `F` | Frame |
| `C` | Comment |
| `K` | Laser |

While you present, `←` and `→` move between frames, `G` lists them and `Esc` stops presenting.

## Run it yourself

You need [Bun](https://bun.sh).

```bash
bun install
bun dev
```

Open [http://localhost:3000](http://localhost:3000). Drawing, templates, frames and comments work without any keys.

To turn on the assistant, shared boards, web search or analytics, copy the example file and fill in the keys you need:

```bash
cp .env.example .env.local
```

### Environment variables

| Variable | Purpose |
| --- | --- |
| `ANTHROPIC_API_KEY` | Turns on the assistant. |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | Upstash Redis, which counts assistant requests and today's cost, and stores a running reply, so that it continues after a page reload. The Upstash integration on the Vercel Marketplace sets both. `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` work too. |
| `DAILY_AI_LIMIT_USD` | The most the assistant may cost the whole site in a day, in US dollars, such as `3`. |
| `DATABASE_URL`, `DATABASE_URL_UNPOOLED` | Postgres, which holds accounts and each person's monthly usage. Migrations use the unpooled address. |
| `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` | Sign-in. The URL is the address people open, such as `http://localhost:3000`. |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | The two ways to sign in. Sign-in stays off until all four and the settings above are set. |
| `GITHUB_WEBHOOK_SECRET` | Checks that a sponsorship event really came from GitHub |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Pro payments through Stripe. The second one checks that a payment event really came from Stripe. |
| `STRIPE_PRICE_MONTHLY`, `STRIPE_PRICE_YEARLY`, `STRIPE_PORTAL_CONFIGURATION` | Ids of the two Pro prices and the billing page. `bun scripts/set-up-stripe.ts` creates them once and prints them. |
| `PRO_OPEN` | `true` sells Pro and gives it to people who pay. Leave it empty to keep Pro hidden. It is read when the app is built. |
| `MCP_OPEN` | `true` lets people connect their own agents at `/api/mcp`. It also needs sign-in, Redis and `LIVEBLOCKS_SECRET_KEY`. Leave it empty to keep it hidden. It is read when the app is built. |
| `VISITOR_SECRET` | Signs the cookie that identifies a visitor. In production, the assistant and shared boards both need one of at least 32 characters (`openssl rand -base64 32`). If you change it, every visitor counts as a new one. |
| `LIVEBLOCKS_SECRET_KEY` | Turns on shared boards. |
| `EXA_API_KEY` | Lets the assistant search the web. |
| `NEXT_PUBLIC_POSTHOG_KEY` | Turns on PostHog analytics. |

The server reads every key except the PostHog one, and never sends them to the browser.

### Assistant limits

Each person has a monthly usage limit in US dollars. Model calls and web searches come out of it.

| Who | Usage limit | The month starts |
| --- | --- | --- |
| Guest | $0.10 a month | With their first message |
| Signed in | $0.35 a month | On the day they signed up |

Guests at one network address share $0.40 a day. Replies already running can go over it. The limits are in `app/api/allowance/limits.ts`.

The assistant usually takes 2 to 5 steps to answer a message. A visitor can take 60 steps every 10 minutes, and a network address 180.

The whole site also has a daily limit in money. The app adds up what each model call and web search costs. Once today's total reaches `DAILY_AI_LIMIT_USD`, the assistant rests until midnight UTC. Replies that are already running can go a little over.

In a production build, the assistant refuses every request when `VISITOR_SECRET`, `DAILY_AI_LIMIT_USD`, Redis or the database is missing, or when Redis or the database does not answer. `bun dev` runs without them, and sets no limits until you add them.

The network address comes from the `x-forwarded-for` header, which Vercel sets itself. On another host, make sure your proxy overwrites it.

### Run Redis locally (optional)

You need Redis to test the daily and 10 minute limits, and replies that continue after a page reload. Docker can run it:

```bash
docker compose up -d   # start
docker compose down    # stop, and clear the counts
```

Then set these in `.env.local`:

```bash
KV_REST_API_URL=http://localhost:8079
KV_REST_API_TOKEN=local-only
DAILY_AI_LIMIT_USD=3
```

Once Redis is set, the assistant needs it running and a daily limit. Remove the two Redis settings to work without limits.

## Development

```bash
bun run lint
bun run typecheck
bun run test:run   # Vitest: unit, component and integration tests
bun run test:e2e   # Playwright, against a production build
bun run build
bun start
```

`bun run demo` records the GIF above. It needs ffmpeg, a running app with `LIVEBLOCKS_SECRET_KEY` set, and Playwright's Chromium. Set `DEMO_URL` if the app is not on port 3000.

### Project structure

```text
thinkix/
├── app/                     # Pages, styles and API routes
│   └── api/
│       ├── agent/           # Streams the assistant's replies
│       ├── agents/          # Boards for people's own agents
│       ├── mcp/             # The MCP server
│       └── collaboration/   # Creates Liveblocks tokens
├── features/
│   ├── agent/               # Assistant pane, its board commands and live drawing
│   ├── board/               # Canvas, plugins and grid
│   ├── collaboration/       # Sharing, rooms and cursors
│   ├── comments/            # Pins, threads and the comment list
│   ├── connected-agents/    # Agents dialog, consent page and notices
│   ├── dialogs/             # Mermaid and Markdown import
│   ├── frames/              # Frames and the frame list
│   ├── present/             # Present mode
│   ├── storage/             # Autosave and the board switcher
│   ├── templates/           # The gallery and its boards
│   └── toolbar/             # Toolbars and the main menu
├── packages/
│   ├── ai/                  # Model, prompts and tool schemas
│   ├── collaboration/       # Yjs document, presence and shared comments
│   ├── file-utils/          # Open, save and export
│   ├── mermaid-to-thinkix/  # Turns Mermaid into board elements
│   ├── plait-utils/         # Helpers for reading and changing a board
│   ├── shared/              # Types and themes
│   ├── storage/             # Boards in IndexedDB
│   ├── thinkix-dsl/         # The language the assistant draws in
│   └── ui/                  # Buttons, menus and other controls
├── patches/                 # Fixes to the Plait packages
├── scripts/                 # Coverage summary, comment lint rule and demo recorder
├── shared/constants/        # Tools, icons and toolbar styles
└── tests/
```

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). To report a security problem, see [SECURITY.md](SECURITY.md).

## Support Thinkix

Thinkix is free and open source. [Sponsors](https://github.com/sponsors/Kripu77) help pay for hosting and the assistant everyone uses for free. They get a Supporter badge next to their name.

GitHub sends each sponsorship to `/api/webhooks/github` once and never again. If one is missed, run `bun scripts/rebuild-sponsors.ts` to read the whole list again, and don't press Redeliver on the old event.

## License

[MIT](LICENSE)
