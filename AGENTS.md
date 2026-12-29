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
| `app/api/collaboration/auth` | Liveblocks tokens, one room per token. |
| `features/board` | `BoardCanvas`, the Plait plugins, grid, insertion helpers. |
| `features/agent` | Assistant pane and the board commands Claude calls (`tools/commands`). |
| `features/collaboration` | Room, invite and status UI. `useRoomSession`: the `?room=` parameter alone decides whether a tab collaborates. |
| `features/dialogs` | Mermaid and Markdown import. |
| `features/storage`, `packages/storage` | Autosave and the Dexie board store. Each joined room has its own local board. Comments wait here until a room has them. |
| `packages/ai` | Models, system prompt, tool schemas, web search. |
| `packages/collaboration` | Yjs document, presence, remote cursors. |
| `packages/thinkix-dsl` | The language the assistant draws in: streaming parser and the guide the model reads. No dependencies. Its layout is in `features/agent/drawing`. |
| `packages/mermaid-to-thinkix` | Renders with Mermaid, reads the laid-out SVG, returns Plait elements. |
| `packages/shared` | Types and theme logic, no JSX. |
| `packages/ui` | The only home for control styles. Feature code should not override them. |
| `shared/constants` | Tools, icons, and the `THEME` class strings for floating bars. |

## Rules that are easy to break

- **Keys stay on the server.** `ANTHROPIC_API_KEY`, `EXA_API_KEY`, `LIVEBLOCKS_SECRET_KEY` and `VISITOR_SECRET` are read only on the server. Never accept one from the client or prefix one with `NEXT_PUBLIC_`.
- **Conversation history is append-only.** Claude's thinking blocks stop working when earlier turns change, and the prompt cache misses. Board context travels as a data part on each user message, not in the system prompt. The system prompt and tools are one cache shared by everyone, so nothing personal or dated goes in them. At 450,000 tokens Claude writes a summary into its own reply. From then on the browser keeps the whole chat but sends only from the summary on. The summary can repeat the system prompt, so never show it.
- **A tool call acts once.** A reply is read again from its start after a reload, so `onToolCall` claims each call in the saved chat before it acts. A drawing is the exception: its ids come from the call, so it finds the shapes it already put down.
- **Screen and board positions** convert through Plait (`toHostPoint`, `toViewBoxPoint` and their inverses). They read the DOM; the stored viewport lags behind panning.
- **Controls come from shadcn.** Reuse `packages/ui` first, install a missing one from shadcn, and build by hand only when shadcn has nothing that fits.
- **Colours, shadows and radii are tokens** in `app/globals.css`, defined for light, dark and each board theme. No raw colours in components.
- **Motion** is 150 to 200ms on colour, opacity, shadow and transform only.
- **Plugin order** in `BoardCanvas.tsx` matters.
- Do not add webpack or Turbopack aliases for `@plait/*`.

## Code conventions

### Comments — default is zero

Write code that does not need comments. Before adding any comment, apply this test: **does it explain WHY something is done this way, in a way the code itself cannot?** If it describes WHAT the code does, delete it and rename variables/functions until the code speaks for itself.

**Never write comments like these:**

```ts
// Loop through elements and filter selected ones
const selected = elements.filter(isSelected);

// Set the active tool to pen
setActiveTool('pen');

// Check if the board exists
if (!board) return null;

/** Handles the click event */
function handleClick() { ... }

// Initialize state
const [count, setCount] = useState(0);
```

**These are acceptable** (non-obvious why, workaround context, gotcha warnings):

```ts
// Plait re-orders jsonb keys on write; serialize canonically or prompt
// caching breaks downstream. See #142.
const payload = canonicalize(element);

// updatePointerType has no native hook — patched in with-tool-sync.ts
BoardTransforms.updatePointerType = patchedUpdatePointerType;

// Liveblocks never sends undefined, so only null clears the cursor for others.
updateMyPresence({ cursor: null });
```

JSDoc is allowed only on exported package APIs (`packages/*`), never on internal functions whose name and signature already tell the story.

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
- `const`-first. Only use `let` when reassignment is genuinely needed.
- Single-responsibility functions. If a function does two things, split it.
- Keep PRs focused.
