import { createMCPClient, type CallToolResult, type MCPClient } from '@ai-sdk/mcp';

export interface AppServer {
  url: string;
  headers?: Record<string, string>;
}

export async function openServer<Result>(
  { url, headers }: AppServer,
  key: string,
  limit: AbortSignal,
  act: (client: MCPClient) => Promise<Result>,
): Promise<Result> {
  const client = await createMCPClient({
    clientName: 'thinkix',
    transport: {
      type: 'http',
      url,
      headers: { ...headers, Authorization: `Bearer ${key}` },
      redirect: 'error',
      fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.any([limit, ...(init?.signal ? [init.signal] : [])]) }),
    },
  });
  try {
    return await act(client);
  } finally {
    await client.close().catch(() => {});
  }
}

export function readText({ content, structuredContent }: CallToolResult): string {
  const parts = Array.isArray(content) ? content : [];
  const texts = parts.flatMap((part) => {
    if (part.type === 'text') return part.text;
    return part.type === 'resource' && 'text' in part.resource ? String(part.resource.text) : [];
  });
  const other = structuredContent ? JSON.stringify(structuredContent) : 'The app sent no text.';
  return texts.join('\n') || other;
}
