# Run Thinkix yourself

`bun install` and `bun dev` give you the board, with no keys. Each part below turns on when you set its values.

Copy the example file, and fill in only what you need:

```bash
cp .env.example .env.local
```

Restart the app after a change. Some menu items are decided when the app is built, so in production, build it again too.

The server reads every value below and never sends one to the browser, except the PostHog key.

## Settings

### Assistant

| Variable | What it does |
| --- | --- |
| `ANTHROPIC_API_KEY` | Turns on the assistant. The model it uses is in [`registry.ts`](../app/api/agent/models/registry.ts). |
| `EXA_API_KEY` | Lets the assistant search the web. |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | Upstash Redis. It counts requests and today's cost, and keeps a running reply, so that it continues after a page reload. The Upstash integration on the Vercel Marketplace sets both. `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` work too. |
| `DAILY_AI_LIMIT_USD` | The most the assistant may cost the whole site in a day, in US dollars, such as `3`. |
| `VISITOR_SECRET` | Signs the cookie that identifies a visitor. Production needs one of at least 32 characters. If you change it, every visitor counts as a new one. |

Make a secret with `openssl rand -base64 32`.

### Shared boards

| Variable | What it does |
| --- | --- |
| `LIVEBLOCKS_SECRET_KEY` | Turns on shared boards. With sign-in and Redis, it also lets people connect their own agents at `/api/mcp`. |

### Accounts

| Variable | What it does |
| --- | --- |
| `DATABASE_URL`, `DATABASE_URL_UNPOOLED` | Postgres, which holds accounts and each person's monthly usage. Migrations use the unpooled address. Without a pooler, give both the same address. |
| `BETTER_AUTH_SECRET` | Signs people's sessions. |
| `BETTER_AUTH_URL` | The address people open, such as `http://localhost:3000`. |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | Sign-in with GitHub. The callback address is `/api/auth/callback/github`. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Sign-in with Google. The callback address is `/api/auth/callback/google`. |

Sign-in stays off until all of these are set, for both GitHub and Google.

Create the tables before you first start the app, and again after each update. On Vercel, a production build does this itself.

```bash
bun run db:migrate
```

### Connected apps

These need sign-in. An app stays hidden until its settings are there.

| Variable | What it does |
| --- | --- |
| `CONNECTOR_KEYS` | Encrypts people's logins to their apps. Every app needs it. Write it as `1:` and then a secret from `openssl rand -base64 32`. To change it later, follow [AGENTS.md](../AGENTS.md#rules-that-are-easy-to-break). |
| `CONNECTOR_GITHUB_ID`, `CONNECTOR_GITHUB_SECRET`, `CONNECTOR_GITHUB_SLUG` | Your GitHub App. The slug is its name in `github.com/apps/<slug>`. It needs to read Contents and Pull requests, and to read and write Issues. This is not the sign-in app above. |
| `CONNECTOR_LINEAR_LOCAL_ID`, `CONNECTOR_NOTION_LOCAL_ID`, `CONNECTOR_ATLASSIAN_LOCAL_ID`, `CONNECTOR_GRANOLA_LOCAL_ID`, `CONNECTOR_POSTHOG_LOCAL_ID` | Only for a site without `https`, such as your computer. Each is the id of a client you register with that app. Jira and Confluence share the Atlassian one. On an `https` site, leave them empty and these apps work without settings. |
| `CRON_SECRET` | Protects the daily job that ends logins nobody has used for 14 days. Vercel runs the job and sends the secret. On another host, call `/api/connectors/clean` once a day with the header `Authorization: Bearer <secret>`. |

The callback address for every app is `/api/connectors/callback`.

### Pro and sponsors

| Variable | What it does |
| --- | --- |
| `PRO_OPEN` | `true` sells Pro and gives it to people who pay. Pro has a higher usage limit, keeps boards in step across devices, and lets people's own agents use their synced private boards. Leave it empty to keep Pro hidden. |
| `STRIPE_SECRET_KEY` | Pro payments through Stripe. |
| `STRIPE_WEBHOOK_SECRET` | Checks that a payment event really came from Stripe. Send events to `/api/webhooks/stripe`: `checkout.session.completed`, `invoice.paid`, `charge.refunded` and every `customer.subscription` one. |
| `STRIPE_PRICE_MONTHLY`, `STRIPE_PRICE_YEARLY`, `STRIPE_PORTAL_CONFIGURATION` | Ids of the two Pro prices and the billing page. `bun scripts/set-up-stripe.ts` creates them once and prints them. |
| `GITHUB_WEBHOOK_SECRET` | Checks that a sponsorship event really came from GitHub. Send events to `/api/webhooks/github`, as JSON. |

GitHub sends each sponsorship once and never again. If one is missed, run `bun scripts/rebuild-sponsors.ts` to read the whole list again, and don't press Redeliver on the old event. It needs the [GitHub CLI](https://cli.github.com), signed in as the account people sponsor.

### Analytics

| Variable | What it does |
| --- | --- |
| `NEXT_PUBLIC_POSTHOG_KEY` | Turns on PostHog analytics. |

## Run Redis locally

You need Redis to test the daily and 10 minute limits, replies that continue after a page reload, and people's own agents. Docker can run it:

```bash
docker compose up -d
```

Then set these in `.env.local`:

```bash
KV_REST_API_URL=http://localhost:8079
KV_REST_API_TOKEN=local-only
DAILY_AI_LIMIT_USD=3
```

Once Redis is set, the assistant needs it running and a daily limit. Remove the two Redis settings to work without them.

To stop Redis and clear the counts:

```bash
docker compose down
```

## Before production

On Vercel, a push builds and starts the app. Elsewhere, build it and then start it:

```bash
bun run build
bun start
```

In a production build, the assistant refuses every request until all of these are set. It also refuses when Redis or the database does not answer.

- `ANTHROPIC_API_KEY`
- `VISITOR_SECRET`
- `DAILY_AI_LIMIT_USD`
- Redis
- The database, with its tables

Shared boards need `VISITOR_SECRET` too. Titles and icons for links need it and Redis.

Limits for one network address read the `x-forwarded-for` header, which Vercel sets itself. On another host, make sure your proxy overwrites it. If it doesn't, anyone can send a made-up address and get around them.

## Limits

`bun dev` sets no limits until you add Redis or a database. The amounts are in [`limits.ts`](../app/api/allowance/limits.ts), and the number of requests is in [`usage-limit.ts`](../app/api/agent/usage-limit.ts).

- **Each person** has a monthly usage limit. Model calls and web searches come out of it.
- **The month** starts with a guest's first message, on the day a member signed up, or on the day they got Pro.
- **Guests at one network address** also share a daily limit.
- **The whole site** rests until midnight UTC once today's cost reaches `DAILY_AI_LIMIT_USD`.
- **Requests** are limited every 10 minutes, for each visitor and each network address. One message can take several.

Replies that are already running can go a little over.
