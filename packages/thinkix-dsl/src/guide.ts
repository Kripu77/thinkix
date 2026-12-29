import { ICONS } from './types';

export const LANGUAGE_GUIDE = `One thing per line. Start each part at the left edge with its kind (flow, sequence, mind or notes) and indent what is inside it. An example with every part:

# Checkout
flow right
  web: Web app | Next.js {desktop}
  auth: Signed in? {diamond}
  web -> auth: Checks out
  group core: Core services
    orders: Orders API {package}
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
- flow has boxes and arrows. Use "flow right" for up to about six steps in a row, and "flow down" for anything longer.
- A box is an id, a colon and its label. Lines starting with - under a box are fields inside it, for tables and classes.
- Text after a | is a small second line. Use it for the technology or a short fact, and leave it out when there is nothing to add.
- Everything indented under a group sits inside it.
- -> is an arrow, --> is dashed, <-> points both ways and -- is a plain line. The label is optional.
- sequence shows who calls whom, in order.
- mind takes its centre topic on the same line.

Shapes: {pill} start or end, {diamond} decision, {database}, {document}, {oval}, {cloud} outside system, {hexagon}. Plain boxes need none.
Colours: {yellow} {blue} {green} {pink} {purple} {orange}.
Icons: ${ICONS.map((icon) => `{${icon}}`).join(' ')}. Give each box of a system or architecture the icon that fits, and leave icons out of plain step-by-step flows.
A shape, a colour and an icon go together in any order: {database orange chart}.

Good drawings:
- Write each box before the arrows that use it, and arrows straight after the boxes they join, so it builds up in a sensible order.
- Keep labels to a few words and arrow labels to one to three. Use \\n for a line break inside a label.
- Leave boxes plain. Mark the one thing that matters most with {orange}. Use another colour only when asked or when it means something.
- Ids are short, unique words. Arrows join boxes, not groups.`;
