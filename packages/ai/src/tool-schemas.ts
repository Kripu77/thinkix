import { z } from 'zod';
import { LANGUAGE_GUIDE } from 'thinkix-dsl';

export const describeDraw = (opening: string) => `${opening}

${LANGUAGE_GUIDE}`;

const SOURCES = `Sources: a drawing of anything read from a connected app or found on the web always says where it came from. Put {@address} at the very end of the line, after any other braces. It is the full web address, exactly as you read it. When an app’s answer leaves it out, cat connectors/<app> shows how to write it. Any other address gets no link.
- Boxes that are items there, like issues, pages or files: on each of them, as in
  menu: Menu closes too early {orange} {@https://github.com/owner/repo/issues/12}
  login: Checks the password {@https://github.com/owner/repo/blob/HEAD/src/login.ts}
- A drawing of what one page, issue or file says: once, on its # title or centre topic, as in
  # Login plan {@https://app.notion.com/p/7814191c586e4680b3f389ca30f55813}
- A drawing that joins several pages, like a web search: each page on the boxes it backs up, as in
  - Sprints last a month or less {@https://scrumguides.org/scrum-guide.html}
- Your reply after it: each item it names, and the page it came from, as in
  I’d start with [Menu closes too early](@https://github.com/owner/repo/issues/12).`;

const draw = {
  description: `${describeDraw(
    'Draw on the current board in the board language. Each line appears on the board as you write it, and the board does the layout, so never write positions.',
  )}

${SOURCES}`,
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
- while a board is shared, only that board can be reached
- /BoardName/ is a board path

Navigation:
  ls              list elements in the current board
  ls --page <n>   the next 100 elements
  ls /            list all boards, each with its collection and tags
  ls -a           the same list
  cd <board>      switch to a board by unique name or id
  pwd             show the current board path

Board operations:
  mkdir <name>    create a new board and switch into it
  mv "/Old name/" "/New name/"    rename a board
  rmdir <name>    delete a board by unique name or id, except the last remaining board. The person is asked to agree each time, so run it alone and do not ask first

Collections and tags sort the person's boards. A board is in one collection or none, and can have many tags:
  ls collections/   ls tags/              what there is. ls collections/Travel lists the boards in one
  mkdir collections/Travel                make one. It picks a fitting icon and color by itself
  mv <board> [<board> ...] collections/Travel/    move boards in, all in one command
  mv collections/Travel/<board> /         take a board out
  mv collections/Travel collections/Trips rename it
  patch collections/Travel icon=plane color=blue
  patch /<board>/ tags=+client,-draft     add and remove tags. A new tag is made
  rm collections/Travel                   remove a collection, never its boards
  mkdir, mv, patch and rm work the same on tags/client, which has a color and no icon

Element operations:
  cat <id>        read element details
  cat --image <id...>  see the picture in an image, or in a mind map box with one. Only when the message is about what it shows
  touch <type> [text] create a simple shape, sticky, or text element
  touch topic <parent-id> <text>    add a topic to a mind map, under any topic in it
  rm <id...>      delete elements
  cp <id>         duplicate an element
  patch <id> key=value    change it in place: text, at=x,y, size=WxH, shape, icon, from and to of an arrow, parent of a mind map topic, fill, stroke, color, textColor, fontSize, bold, italic
  grep <pattern>  search elements by text
  select <id...>  highlight elements
  frame <name> <id...>  put elements in a named frame, after the frames there are
  select --clear  clear selection

Templates, read only:
  ls /templates                 list the groups and the names in each
  ls /templates/<group>         say what each one in a group is for
  cat /templates/<group>/<name> read its parts, and how to fill them in
  cp /templates/<group>/<name> <id>="new words" ...  add it to the current board with your words in it

Comments on a shared board:
  ls comments/<board-id>                  list open comments
  ls comments/<board-id>/resolved/        list resolved comments
  cat comments/<board-id>/<comment-id>    read a whole thread
  grep <pattern> comments/<board-id>/     search comments
  echo "text" >> comments/<board-id>/<comment-id>                      reply
  mv comments/<board-id>/<comment-id> comments/<board-id>/resolved/    resolve
  mv comments/<board-id>/resolved/<comment-id> comments/<board-id>/    reopen

Apps the person connected, like GitHub, Linear and Notion. Act on one with use_connector:
  ls connectors                  list the apps
  cat connectors/<app>[/<tool>]  its tools with their main inputs, or one tool's full input

Preferred usage:
- use ls before modifying existing board content
- use ls / before switching or deleting boards when uncertain
- use mkdir when you need a fresh board

Chaining:
- &&, ||, ; and line breaks are supported when useful, but never with rmdir
- do not use pipes, shell comments, env vars or subshells, and use echo and >> only to reply to a comment`,
  parameters: z.object({
    command: z.string().describe('Canvas workspace command to execute'),
  }),
};

const web_search = {
  description:
    'Search the public web for fresh or external information. Use this only when current facts, outside knowledge, or explicit research are needed. Prefer concise queries.',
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

const ask = {
  description:
    'Ask the person up to three short questions with choices, and wait for the answers. They can also type their own. The answers come back in the order you asked. An empty one was skipped, so do not ask again. If you were asking permission, that means no. Otherwise carry on with your best guess.',
  parameters: z.object({
    questions: z
      .array(
        z.object({
          question: z.string().regex(/\S/).max(500).describe('One short question, in plain words'),
          options: z
            .array(
              z.object({
                label: z.string().regex(/\S/).max(200).describe('The choice, in a few words'),
                description: z.string().max(300).optional().describe('One short line, only when the label needs it'),
              }),
            )
            .min(2)
            .max(4)
            .describe('Different choices, the best guess first. Never add "Other", the person can always type'),
          multiple: z.boolean().optional().describe('True when more than one choice can be right'),
        }),
      )
      .min(1)
      .max(3)
      .describe('Usually one. Add another only when both change what you do'),
  }),
};

const use_connector = {
  description:
    'Use one tool of an app the person connected, like GitHub. First run cat connectors/<app> to see its tools, unless you already did. When the app still has to be connected, the chat shows a button for it. Then say so in a few words and stop. The chat asks the person before anything is written, so don’t ask first. Do say in a few words what you are about to change, by its name and not its id.',
  parameters: z.object({
    tool: z.string().max(200).describe('The app and its tool, like github/list_issues'),
    input: z.record(z.string(), z.unknown()).describe('The inputs of that tool'),
  }),
};

export type UseConnectorInput = z.infer<typeof use_connector.parameters>;

export interface UseConnectorOutput {
  text: string;
  isError?: boolean;
  needs?: 'connect' | 'connect-again' | 'write';
  answer?: 'no' | 'not-here' | 'always';
}

export type AskInput = z.infer<typeof ask.parameters>;

export interface AskOutput {
  answers: string[][];
}

export const toolSchemas = { draw, run, web_search, ask, use_connector } as const;
