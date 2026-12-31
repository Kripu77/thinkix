# thinkix-dsl

A small language for drawing on a Thinkix board. One line adds one thing, and nobody writes positions: the board does the layout.

```text
# Checkout
flow right
  web: Web app | Next.js {desktop}
  auth: Signed in? {diamond}
  group core: Core services
    orders: Orders API {package}
  web -> auth: Checks out
  auth -> orders: Yes
```

`DrawingParser` reads a drawing while it is still being written, so shapes can appear line by line.

```ts
import { DrawingParser } from 'thinkix-dsl';

const parser = new DrawingParser();
parser.read(textSoFar); // everything written so far, not only the newest chunk
parser.read(allText, true); // finished, so the last line counts too
parser.blocks; // title, frame, flow, sequence, mind and notes, ready to lay out
```

`LANGUAGE_GUIDE` is the description a model reads to write the language, with every shape, colour and icon.

The package has no dependencies. Turning blocks into board shapes happens in `features/agent/drawing`.
