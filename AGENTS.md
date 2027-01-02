# Thinkix

An infinite canvas whiteboard: Next.js 16, React 19, the Plait board library, an assistant that runs on Claude, and live collaboration over Liveblocks and Yjs. Bun workspaces hold the shared code.

## Commands

```bash
bun install
bun dev                 # http://localhost:3000
bun run lint
bun run typecheck
bun run test:run        # Vitest once; add a path or -t "name" for one test
bun run test:e2e        # Playwright against a production build on :3100
bun run build
```

Never run `bun test`: it starts Bun's own runner, which this project does not configure.

`@plait/draw` is patched through `patchedDependencies` in `package.json`. To change it, run `bun patch @plait/draw`, never edit `node_modules`.

## Where things live

| Path | What it owns |
| --- | --- |
| `app/api/agent` | The only place that talks to Anthropic. `GET` says whether a key is set, `POST` streams a reply. `replies/[id]` reads a running reply again or stops it. |
| `app/api/agent/models` | The model registry and dated price lists, server only. Nothing else names a model. The meter turns every call and search into a cost in whole nano-dollars. |
| `app/api/db` | The Drizzle schema, SQL migrations and the only database connection. A production build on Vercel runs the migrations, so each must also work with the version that is live. |
| `app/api/allowance` | Each person's monthly usage limit. Ledger rows are never edited: a correction is a new row. |
| `app/api/plan` | Who has paid, through GitHub Sponsors or Stripe, plus Stripe's checkout and billing page. A Stripe event only says which subscription to fetch: what Stripe says now is what gets saved. `findPro` is the only answer to "is this person Pro?", and says no until `PRO_OPEN` is on. |
| `app/api/connectors` | Logins to a person's own apps. The only place that sees their keys, which `seal.ts` encrypts for one row each. One refresh runs at a time, under a row lock. `call.ts` is the only way to an app's tools: it checks the login, our list, the inputs and the person's OK before anything is sent. `limits` in the list refuses single inputs, such as Notion’s `allow_deleting_content`. If a tool on the list may do more than before, clear its name from every `always_allowed` in the same change. `clean` runs daily and ends a login after 14 days without use. |
| `app/api/mcp` | The MCP server for people's own agents: `read`, `draw` and `run`, with templates, comments and pictures. Closed until sign-in, Redis and Liveblocks are set up. It never calls Anthropic and never shows a room id, because a room id opens the board. |
| `app/api/agents` | Which boards a person's agents can use, and every change an agent makes: lock, load, change, keep a copy, save the difference. `place.ts` is the only file that connects to Liveblocks, and `synced-boards.ts` opens a Pro member’s private boards. `pictures/[ticket]` takes one picture file at an address that works once. A board an agent makes opens at `/open/<id>`, for its owner only. |
| `app/api/webhooks` | Signed events from outside. Each is saved once, with the change it caused. |
| `app/api/auth` | Sign-in with Better Auth. `readPerson` says who a request belongs to: an account, or the visitor cookie. The site answers with and without www, and boards stay in the browser of each, so never redirect one to the other: `address.ts` shares the sign-in and brings people back to where they started. |
| `app/api/collaboration/auth` | Liveblocks tokens, one room per token. |
| `app/api/link-preview` | Opens a linked page once, for its title and icon. Only through `guarded-fetch`, and the address is never logged. |
| `app/api/video-picture` | Passes on a video's picture from YouTube. The picture is never saved in a board. |
| `app/public-pages.ts` | The pages search engines may list: the sitemap, the footer and the home page’s links read it. `app/guide-page.tsx` lays out the ones that explain Thinkix. A page for one person, and any address with `?room=`, answers noindex instead. |
| `features/board` | `BoardCanvas`, the Plait plugins, grid, insertion helpers. |
| `features/agent` | Assistant pane and the board commands Claude calls (`tools/commands`). |
| `features/collaboration` | Room, invite and status UI. `useRoomSession`: the `?room=` parameter alone decides whether a tab collaborates. |
| `features/connected-agents` | The “Connect an agent” dialog, the consent page, `/open/<id>`, connected agents and the notice with Undo. `features/agent` is our own assistant. |
| `features/first-visit` | The empty middle of a board: “Start from a template”, or the box for someone new. `neverDrawnBoardId` in the browser’s own storage marks a browser that never drew, and a browser from before the box has no mark. The box only hands a line or an example to `agent-store`. The chat sends, draws and answers. |
| `features/frames` | The frame plugin, its actions, and the frame list. |
| `features/present` | Present mode: the talk's state, bar and camera moves. |
| `features/comments` | Pins, threads and the comment list, on shared and unshared boards. |
| `features/links` | The link card, and what happens after an address is added. A link is one icon leaf in front of the words: `packages/plait-utils/lib/links.ts` decides what counts as an address. |
| `features/videos` | YouTube pictures and the one player. The player sits in its own layer over the board and is never moved in the page, or the video starts again. `useClearOfPlayer` keeps bars and menus off it. |
| `features/collections` | The Boards page over the live board, the board menu, the New board pop-up, and collections and tags. It loads on first use. The word “Collections” is only in `packages/collections/src/words.ts`. |
| `features/pictures` | The small picture of each board. It is drawn while nobody draws, kept in this browser only, and the first thing to go when storage is full. |
| `features/templates` | The gallery. `templates.json` lists the templates and `boards/` holds one file per version. After changing one, run `bun scripts/draw-template-pictures.ts` for its small picture. |
| `features/toolbar` | Board, zoom and selection toolbars, the style bar, and the main menu. `StyleBar` changes the selection, or the look of the next thing when a drawing tool is picked. |
| `features/dialogs` | Mermaid and Markdown import, and the Mermaid page’s editor, which only ever makes a new board. |
| `features/account` | Sign-in dialog, the account's menu items and account deletion. |
| `features/usage` | The usage meter, and the plan and pricing pages. |
| `features/connectors` | The connectors page. `catalog.ts` lists the apps and the tools we allow: what is not on it does not exist. An app stays hidden while its settings are missing. On the live site only GitHub needs any. The others need none: their client id is the address of `app/api/connectors/client`. On your computer they need `CONNECTOR_LINEAR_LOCAL_ID` and so on, and Jira and Confluence share `CONNECTOR_ATLASSIAN_LOCAL_ID`. `{@address}` in a drawing and `[name](@address)` in a reply link to what was read: `features/agent/sources.ts` looks for that web address in the chat’s own answers, and one nobody read gets no link. A new app needs its site in `addresses.ts`, and a pattern there only when its answers leave addresses out. The board may import only `ready-connectors.tsx`, `connection-store.ts` and `PlugButton.tsx`; the rest loads on first use. After changing a tool, run `bun scripts/check-connector-tools.ts github <account>`. |
| `features/pro` | Prices, the Pro dialog, and what happens after someone pays. Its welcome throws confetti once, the one exception to the motion rule below. |
| `features/sync` | Sends synced boards to the account and brings them back: the offer, sign-out and the state on the plan page. `packages/storage/lib/synced-boards.ts` keeps each board's Yjs document and mark beside its row. |
| `features/backdrop` | The dots behind every page except the board, drawn with `shaders` in the theme's own colours. They swell in slow waves and swirl around the pointer. `app/site-page.tsx` puts them there. They never load on the board, send no telemetry, and show nothing without WebGPU. |
| `features/storage`, `packages/storage` | Autosave and the Dexie board store. Each joined room has its own local board. Comments wait here until a room has them. |
| `packages/ai` | System prompt, tool schemas, web search. |
| `packages/collections` | One small Yjs document per person: collections, tags and which board is where. Icons and colours are saved by name. It is never part of a board, so people on a shared board never see it. |
| `packages/collaboration` | Yjs document, presence, remote cursors. |
| `packages/file-utils` | Opens and saves `.thinkix` files, opens Excalidraw ones, and exports SVG, PNG and JPG. |
| `packages/board-tools` | Draws, reads and changes a board: the layout, the commands, the element builders and the text that describes a board. `elements/last-look.ts` keeps how the next thing will look, in Plait’s own memory. No colour is saved as no key, so it follows the theme. |
| `packages/plait-utils` | Helpers on a Plait board: what a frame is, its members and order; text marks; Markdown to a mind map. |
| `packages/thinkix-dsl` | The language the assistant draws in: streaming parser and the guide the model reads. No dependencies. Its layout is in `features/agent/drawing`. |
| `packages/excalidraw-to-thinkix` | Reads an Excalidraw drawing, returns Plait elements and a list of what had to change. Loads on first use, through `readBoardFile`. |
| `packages/mermaid-to-thinkix` | Renders with Mermaid, reads the laid-out SVG, returns Plait elements. |
| `packages/shared` | Types and theme logic, no JSX. |
| `packages/ui` | The only home for control styles. Feature code should not override them. |
| `shared/constants` | Tools, icons, and the `THEME` class strings for floating bars. |
| `scripts/demo` | Records the README GIF with `bun run demo`. Never runs in CI. |
| `docs/self-hosting.md` | How to run Thinkix on your own server. Write every new setting down here and in `.env.example`, in the change that adds it. The README names none. |

## Rules that are easy to break

- **Keys stay on the server.** `ANTHROPIC_API_KEY`, `EXA_API_KEY`, `LIVEBLOCKS_SECRET_KEY`, `VISITOR_SECRET`, `CONNECTOR_KEYS`, `CONNECTOR_GITHUB_SECRET`, `CRON_SECRET`, the database addresses, the Stripe keys and the sign-in secrets are read only on the server. Never accept one from the client or prefix one with `NEXT_PUBLIC_`. Keys of connected apps never leave `app/api/connectors`, not even in a log.
- **`CONNECTOR_KEYS` is `2:<base64>,1:<base64>`**, 32 random bytes each. The first encrypts, any of them opens. To change it: put a new one in front, deploy, run `bun scripts/reseal-connections.ts`, then remove the old one.
- **Conversation history is append-only.** Claude's thinking blocks stop working when earlier turns change, and the prompt cache misses. Board context travels as a data part on each user message, not in the system prompt. At about 270,000 tokens Claude writes a summary into its own reply. From then on the browser keeps the whole chat but sends only from the summary on. The summary can repeat the system prompt, so never show it.
- **The prompt has three layers**, and the first two are the same on every request of a chat, or the cache misses. No time or place goes in either.
  1. Everyone: tools and system prompt, one cache for all plans. Every plan sends the same tools. If a plan ever leaves one out, the server refuses it instead of hiding it.
  2. This person: a second system block, built on the server from the account and only for Pro. It holds their name. Memory will go here as it was when the chat started. Anything newer goes on the next message.
  3. The newest message: local time, city, board and selection.
- **An attached file is text or a shrunk picture before it leaves the browser.** `packages/ai/src/attachments.ts` holds the limits and the schema for both sides. The server refuses links, because the AI SDK would follow them. Text always goes as `text/plain`, because the Anthropic provider throws on `text/markdown`.
- **A chat keeps its model.** Once there is a second model, a chat stays on the one it started with, because caches and thinking belong to one model.
- **A tool call acts once.** A reply is read again from its start after a reload, so `onToolCall` claims each call in the saved chat before it acts. A drawing is the exception: its ids come from the call, so it finds the shapes it already put down.
- **An agent's access is checked on every call**, from the consent and board rows and not only the token, so Disconnect works at once. Its id in a room starts with `agent_`, and it never counts as a person.
- **A synced board is three rows**: the board, its document and its mark, written in one Dexie transaction. Anything that saves a board goes through `recordSave`, or its work never syncs. Work goes only to the account named on the mark, and only while `syncAccount` is the person signed in.
- **Screen and board positions** convert through `toBoardPoint` and `toClientPoint` in `packages/plait-utils`. They read the DOM; the stored viewport lags behind panning.
- **Controls come from shadcn.** Reuse `packages/ui` first, install a missing one from shadcn, and build by hand only when shadcn has nothing that fits.
- **A long list** has three parts: a function that reads one page and returns `{ items, next }`, `usePages` from `@thinkix/ui/lib/use-pages`, and `LongList` from `@thinkix/ui/components/ui/long-list`. `next` is a position, such as a date and an id, never an offset. Pass a `version` that changes when the data does, and the loaded pages update in place.
- **Colours, shadows and radii are tokens** in `app/globals.css`, defined for light, dark and each board theme. No raw colours in components.
- **Motion** is 150 to 200ms on colour, opacity, shadow and transform only. The only exceptions are the camera glide while presenting, the dots behind every page except the board, and the Boards page with its panels: there things grow out of what was pressed on a spring, and hovers fade in slowly with `hover-soft`. Use the springs in `packages/ui/src/lib/spring.ts`, and never scale the live canvas.
- **Plugin order** in `BoardCanvas.tsx` matters.
- Do not add webpack or Turbopack aliases for `@plait/*`.

## Code conventions

### Comments — default is zero

Names and structure explain the code. Write a comment only when deleting it would lead someone to break something that no test catches: a security trap, lost data, or a library or browser quirk. Never say what the code does. If a test guards it, the test is the comment.

```ts
// A write that is tried again could be stored twice.
const redis = connectRedis({ retries: 0 });
```

`thinkix/no-slop-comments` runs in `bun run lint`, before every push and on every pull request. It allows one `//` line of at most 80 characters, never two in a row, and three in a file. It refuses `/* */` blocks, JSDoc included.

### Simplicity over cleverness

Optimize for the next reader, not for elegance or impressiveness.

**Do:**
```ts
const activeUsers = users.filter(user => user.isActive);
const names = activeUsers.map(user => user.name);
```

**Don't:**
```ts
const names = users.reduce((acc, u) => (u.isActive ? [...acc, u.name] : acc), [] as string[]);
```

Rules:
- Prefer a plain `for`/`filter`/`map` chain over a dense one-liner with nested ternaries, `reduce`-to-build-objects, or point-free composition.
- Prefer 3 obvious lines over 1 dense line. Always.
- Prefer duplication over the wrong abstraction — do not invent a helper or generic until the third usage.
- Early returns over nested conditionals: `if (!board) return null` at the top, not an `else` branch at the bottom.
- No nested ternaries. Extract to a variable or use `if`/`else`.
- If you feel the urge to add a comment explaining clever logic — that is the signal to rewrite the logic, not add the comment.

### Naming

- Functions: verbs (`createBoard`, `handleClick`, `validateBoard`).
- Variables/constants: nouns (`activeUsers`, `boardId`, `GRID_SIZE`).
- Booleans: adjectives/state (`isActive`, `hasPermission`, `shouldRender`).
- Names should be specific enough to be grep-able. Avoid single letters except in tight lambda args (`items.map(x => x.id)` is fine; `function f(x, y, z)` is not).

### Commits — atomic, always

Commit after each logical unit of work. Do not batch unrelated changes.

- One logical change per commit. Refactors, behavior changes, and test additions are separate commits even within the same task.
- If a fix requires a preparatory refactor, commit the refactor first (with no behavior change), then commit the fix.
- Conventional commit format: `fix(collab): …`, `feat(agent): …`, `refactor(board): …`, `test: …`, `chore: …`.
- Commit messages: subject says WHAT changed, body (when needed) says WHY.

### General

- Feature modules expose a small `index.ts` barrel. Follow existing patterns instead of introducing new ones.
- Before creating a new hook, util, or component, grep the codebase for an existing one that does the same thing.
- Types flow from `@thinkix/shared` (no JSX) and `shared/constants` (JSX allowed).
- `const` only: lint refuses a new `let` or `var`. Older ones are listed in `eslint-suppressions.json`. After removing one, run `bunx eslint . --prune-suppressions`.
- Single-responsibility functions. If a function does two things, split it.
- Keep PRs focused.
