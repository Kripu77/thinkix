# Changelog

All notable changes to Thinkix will be documented in this file.

## Unreleased

### Added

- A first visit that draws: type one line or press an example, and the empty board draws itself
- 21 templates in six groups. Eight have a Simple and a Full version, and the assistant can start from any of them.
- Frames, and a present mode that shows them in order. It has a laser, and people on a shared board can follow it.
- Comments, on shared boards and on boards you have not shared
- Diagrams that draw line by line while the assistant is still writing
- The assistant can rearrange a layout and ask you a question. It can also work on only the part you select.
- The assistant can look at an image on the board when you ask about it.
- The assistant can add, move and remove topics in a mind map you already have.
- Files for the assistant: pictures, PDF, Word and text. Drop them on the chat, paste a picture or use the paperclip.
- Voice input for the assistant, in browsers that support it
- Assistant replies that continue after a page reload
- A phone layout
- Sign-in with GitHub or Google, for more messages to the assistant. Everything else works without an account.
- A Supporter badge for people who sponsor Thinkix on GitHub
- A monthly usage limit, with a meter in the assistant and a Plan and usage page
- A copy of every board in one download
- Links on shapes, notes, text and mind map nodes, with the site's icon in front of your words. Paste an address, or press Alt+K.
- YouTube videos that play on the board. Paste an address on a mind map node or the bare board, and keep working while it plays. Drag the node's edge to make it bigger.
- Pages that explain Thinkix, connect an agent, and turn Mermaid into a new board
- Excalidraw drawings, fully editable. Open one from the menu, drop it on the board, or copy in Excalidraw and paste here. A message tells you if anything had to change.
- A style bar under the tools for colours, fonts and lines. It shows how the next thing will look, or changes what you have selected.

### Changed

- The assistant runs on Claude Haiku 5.5 with the server's key.
- The assistant rests until midnight UTC once the whole site has cost `DAILY_AI_LIMIT_USD` that day.
- The assistant knows your local date, time and time zone.
- Escape lets go of what you have selected, and so does picking a drawing tool.
- New pen strokes are 3px wide, so handwriting stands out from shape outlines.
- Hand-drawn style is calmer: curves no longer shake, ovals fit their size, closed lines keep their fill, arrowheads are longer, and boxes and diamonds have softer corners.
- Mermaid labels stay on one line, and a block diagram comes in as a picture.
- A drawing by the assistant ends with all of it in view beside the chat, unless you moved the view yourself.

## 0.1.0-alpha

Initial public release candidate.

### Highlights

- Infinite canvas with boards, shapes, text, images, freehand drawing, sticky notes, and mind maps
- AI agent pane that can inspect, create, and edit content on the board
- Mermaid and markdown-to-mindmap insertion flows
- Collaboration support with Liveblocks
- Import/export for `.thinkix`, SVG, PNG, and JPG
- Unit, component, and end-to-end test coverage

### Known Limitations

- Collaboration requires Liveblocks credentials
- Agent web search requires `EXA_API_KEY`
- The AI workflow is optimized for supported diagram and board operations, not arbitrary external actions
- Product polish is still evolving across some advanced flows
