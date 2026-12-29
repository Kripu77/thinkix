import { z } from 'zod';

const draw = {
  description: `Draw on the current board in the board language. Each line appears on the board as you write it, and the board does the layout, so never write positions.

One thing per line. Start each part at the left edge with its kind (flow, sequence, mind or notes) and indent what is inside it. An example with every part:

# Checkout
flow right
  web: Web app
  auth: Signed in? {diamond}
  web -> auth: Checks out
  group core: Core services
    orders: Orders API {blue}
    db: Orders {database}
      - id: uuid
      - total: money
  auth -> orders: Yes
  orders --> db: Saves
sequence
  user: Customer
  api: API
  user -> api: Sign in
  api -> api: Check password
  api --> user: Token
mind Launch plan
  - Marketing
    - Press kit
  - Product
notes
  - Ship in March {yellow}

- # is a heading above the drawing. Use only the parts the request needs, usually one.
- flow has boxes and arrows. Use "flow down" for tall processes and "flow right" for systems.
- A box is an id, a colon and its label. Lines starting with - under a box are fields inside it, for tables and classes.
- Everything indented under a group sits inside it.
- -> is an arrow, --> is dashed, <-> points both ways and -- is a plain line. The label is optional.
- sequence shows who calls whom, in order.
- mind takes its centre topic on the same line.

Shapes: {pill} start or end, {diamond} decision, {database}, {document}, {oval}, {cloud} outside system, {hexagon}. Plain boxes need none.
Colours: {yellow} {blue} {green} {pink} {purple} {orange}. Shape and colour go together: {diamond yellow}.

Good drawings:
- Write each box before the arrows that use it, and arrows straight after the boxes they join, so it builds up in a sensible order.
- Keep labels to a few words and arrow labels to one to three. Use \\n for a line break inside a label.
- Use one accent colour to mark one kind of thing, or no colour.
- Ids are short, unique words. Arrows join boxes, not groups.`,
  parameters: z.object({
    drawing: z.string().describe('The drawing in the board language, with real line breaks'),
  }),
};

const run = {
  description: `Execute canvas workspace commands.

This is not a general Unix shell.
Use only the supported canvas commands below. Command results are structured; trust returned ids, paths, summaries, and data over guesses.

Workspace model:
- / contains boards
- /BoardName/ is a board path

Navigation:
  ls              list elements in the current board
  ls /            list all boards
  ls -a           list all boards
  cd <board>      switch to a board by unique name or id
  pwd             show the current board path

Board operations:
  mkdir <name>    create a new board and switch into it
  rmdir <name>    delete a board by unique name or id, except the last remaining board

Element operations:
  cat <id>        read element details
  touch <type> [text] create a simple shape, sticky, or text element
  rm <id...>      delete elements
  cp <id>         duplicate an element
  patch <id> key=value
  grep <pattern>  search elements by text
  select <id...>  highlight elements
  select --clear  clear selection

Preferred usage:
- use ls before modifying existing board content
- use ls / before switching or deleting boards when uncertain
- use mkdir when you need a fresh board

Chaining:
- &&, ||, and ; are supported when useful
- do not use pipes, redirects, comments, env vars, subshells, or shell builtins like echo`,
  parameters: z.object({
    command: z.string().describe('Canvas workspace command to execute'),
  }),
};

const web_search = {
  description:
    'Search the public web for fresh or external information. Use this only when current facts, outside knowledge, or explicit research are needed. Prefer concise queries and summarize findings with source titles or URLs.',
  parameters: z.object({
    query: z.string().describe('The search query.'),
    numResults: z
      .number()
      .min(1)
      .max(10)
      .optional()
      .describe('Number of results to return, from 1 to 10. Defaults to 5.'),
  }),
};

export const toolSchemas = { draw, run, web_search } as const;
