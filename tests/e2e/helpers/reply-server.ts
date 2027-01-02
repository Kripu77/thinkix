import { createServer, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { test as base, type BrowserContext } from '@playwright/test';
import type { UIMessage, UIMessageChunk } from 'ai';

export const PAUSE = 'pause';
export type Script = (UIMessageChunk | typeof PAUSE)[];

type ReplyServer = Awaited<ReturnType<typeof startReplyServer>>;
export type WriteStep = Parameters<typeof startReplyServer>[1];

interface Reply {
  sent: string[];
  readers: Set<ServerResponse>;
  isDone: boolean;
}

export async function startReplyServer(
  context: BrowserContext,
  writeStep: (step: number, messages: UIMessage[]) => Script,
) {
  const replies = new Map<string, Reply>();
  const requests: { messages: UIMessage[]; replyId: string }[] = [];
  const stopped: string[] = [];
  let release = () => {};

  const read = (reply: Reply, response: ServerResponse) => {
    response.writeHead(200, { 'content-type': 'text/event-stream', 'x-vercel-ai-ui-message-stream': 'v1' });
    response.write(reply.sent.join('') || '\n');
    if (reply.isDone) response.end();
    else reply.readers.add(response);
  };

  const write = async (reply: Reply, script: Script) => {
    for (const chunk of script) {
      if (chunk === PAUSE) {
        await new Promise<void>((resolve) => (release = resolve));
        continue;
      }
      const line = `data: ${JSON.stringify(chunk)}\n\n`;
      reply.sent.push(line);
      reply.readers.forEach((reader) => reader.write(line));
    }
    reply.isDone = true;
    reply.readers.forEach((reader) => reader.end());
  };

  const server = createServer(async (request, response) => {
    const replyId = request.url!.split('/replies/')[1];
    const known = replies.get(replyId);
    if (request.method === 'DELETE') {
      stopped.push(replyId);
      response.end();
    } else if (known) {
      read(known, response);
    } else if (replyId) {
      response.writeHead(404).end();
    } else if (request.method === 'GET') {
      response.end(JSON.stringify({ isConfigured: true }));
    } else {
      let body = '';
      for await (const part of request) body += part;
      const asked = JSON.parse(body);
      requests.push(asked);
      const reply: Reply = { sent: [], readers: new Set(), isDone: false };
      replies.set(asked.replyId, reply);
      read(reply, response);
      await write(reply, writeStep(requests.length, asked.messages));
    }
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  await context.route(/\/api\/agent(\/|$)/, (route) =>
    route.continue({ url: `http://127.0.0.1:${port}${new URL(route.request().url()).pathname}` }),
  );

  return {
    requests,
    stopped,
    release: () => release(),
    dropConnections: () => replies.forEach(({ readers }) => readers.forEach((reader) => reader.destroy())),
    forgetReplies: () => replies.clear(),
    close: () => {
      server.close();
      server.closeAllConnections();
    },
  };
}

export const step = (finishReason: 'stop' | 'tool-calls', ...chunks: Script): Script => [
  { type: 'start' },
  { type: 'start-step' },
  ...chunks,
  { type: 'finish-step' },
  { type: 'finish', finishReason },
];
export const say = (delta: string) =>
  step('stop', { type: 'text-start', id: 't' }, { type: 'text-delta', id: 't', delta }, { type: 'text-end', id: 't' });

export const test = base.extend<{ serve: (writeStep: WriteStep) => Promise<ReplyServer> }>({
  serve: async ({ context }, provide) => {
    const servers: ReplyServer[] = [];
    await provide(async (writeStep) => {
      const server = await startReplyServer(context, writeStep);
      servers.push(server);
      return server;
    });
    servers.forEach((server) => server.close());
  },
});

