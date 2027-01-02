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

Press `B` to see all your boards. Sort them into collections, each with its own icon and colour, and add tags to find them again.

### Ask the assistant

Press `Cmd/Ctrl + J` and describe a diagram. It appears on the board line by line while the assistant is still writing it.

The assistant can read, search, edit and rearrange the board. It can start from a template. It can look at an image on the board when you ask about it. It can search the web.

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

Claude Code, Codex, Cursor and other agents that support MCP can read, draw on and edit your shared boards, start from a template, answer comments and add pictures. Open **Connect an agent** in the menu and follow the steps for yours. Then press **Connect**. It can use every board you share, now or later, and make new ones. Boards that are only in your browser stay out of reach. Anyone on the board can undo an agent's last change for 24 hours.

### Connect your apps

Sign in, open [Connectors](https://www.thinkix.app/connectors), and let the assistant read from the apps you already use. Then ask it to draw your open issues, or to turn a page of notes into a mind map.

- **GitHub, Linear and Notion** start as read only. You can also let the assistant create, edit and comment on issues, or on pages in Notion. It asks you before each change, unless you choose Always allow.
- **Jira, Confluence, Granola and PostHog** are read only.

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

You need [Bun](https://bun.sh) and [Node.js](https://nodejs.org) 22.13 or later.

```bash
bun install
bun dev
```

Open [http://localhost:3000](http://localhost:3000). Drawing, templates, frames and comments work without any keys.

To add the assistant, shared boards, sign-in or connected apps, see [Run Thinkix yourself](docs/self-hosting.md).

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). To report a security problem, see [SECURITY.md](SECURITY.md).

## Support Thinkix

Thinkix is free and open source. [Sponsors](https://github.com/sponsors/Kripu77) help pay for hosting and the assistant everyone uses for free. They get a Supporter badge next to their name.

## License

[MIT](LICENSE)
