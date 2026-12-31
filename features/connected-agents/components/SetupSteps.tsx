'use client';

import { useState, type ReactNode } from 'react';
import { CopyIcon } from '@phosphor-icons/react';
import { Button, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, toast } from '@thinkix/ui';
import { useMcpAddress } from '../agents-open';
import { AppIcon, type AppId } from './AppIcon';

const CURSOR_CLIENT_ID = 'https://cursor.com/oauth/mcp-client.json';

async function copy(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    toast('Copied');
  } catch {
    toast('Your browser blocked copying', { description: 'Select the text and copy it yourself.' });
  }
}

function CopyLine({ label, children }: { label: string; children: string }) {
  return (
    <div className="flex items-start gap-1 rounded-lg border bg-muted py-1 pr-1 pl-3">
      <code className="min-w-0 flex-1 self-center py-1 font-mono text-xs wrap-anywhere whitespace-pre-wrap">{children}</code>
      <Button aria-label={`Copy ${label}`} onClick={() => void copy(children)} size="icon" variant="ghost">
        <CopyIcon />
      </Button>
    </div>
  );
}

interface AppSetup {
  id: AppId;
  name: string;
  steps: (address: string) => ReactNode[];
}

const APPS: AppSetup[] = [
  {
    id: 'claude-code',
    name: 'Claude Code',
    steps: (address) => [
      <CopyLine key="add" label="the first command">{`claude mcp add --transport http thinkix ${address}`}</CopyLine>,
      <CopyLine key="login" label="the second command">claude mcp login thinkix</CopyLine>,
    ],
  },
  {
    id: 'codex',
    name: 'Codex',
    steps: (address) => [
      <CopyLine key="add" label="the first command">{`codex mcp add thinkix --url ${address}`}</CopyLine>,
      <>
        If it doesn’t ask you to log in:
        <CopyLine label="the second command">codex mcp login thinkix</CopyLine>
      </>,
      'In the desktop app instead: Settings, MCP servers, Add server, Streamable HTTP. Paste the address, save, restart, then choose Authenticate.',
    ],
  },
  {
    id: 'cursor',
    name: 'Cursor',
    steps: (address) => [
      <>
        Add this to <code className="font-mono text-xs">~/.cursor/mcp.json</code>:
        <CopyLine label="the settings">
          {JSON.stringify({ mcpServers: { thinkix: { url: address, auth: { CLIENT_ID: CURSOR_CLIENT_ID } } } }, null, 2)}
        </CopyLine>
      </>,
      'In Cursor’s MCP settings, find thinkix and log in.',
    ],
  },
  {
    id: 'vs-code',
    name: 'VS Code',
    steps: (address) => [
      <a
        className="underline"
        href={`vscode:mcp/install?${encodeURIComponent(JSON.stringify({ name: 'thinkix', type: 'http', url: address }))}`}
        key="install"
      >
        Add Thinkix to VS Code
      </a>,
      'Or run “MCP: Add Server” from the Command Palette, choose HTTP and paste the address.',
      'Log in when VS Code asks.',
    ],
  },
  {
    id: 'chatgpt',
    name: 'ChatGPT',
    steps: () => [
      'On the web, open Plugins, press the plus button and choose Add custom MCP server.',
      'Name it Thinkix, paste the address and choose OAuth. Tick the box to continue, then create it as a plugin.',
      'Install it, then type @ in a chat to use it. In a work account, an admin may have to add it.',
    ],
  },
  {
    id: 'claude',
    name: 'Claude app',
    steps: () => [
      'On claude.ai, open Customize, then Connectors. Press Add, then Add custom connector.',
      'Paste the address, continue, then choose Add and Connect.',
      'In a team account, an owner adds it first in Organization settings.',
    ],
  },
];

function StepList({ steps }: Pick<AppSetup, 'steps'>) {
  // An agent that logs in checks that this is the address we answer for.
  const address = useMcpAddress()!;
  return (
    <ol className="grid list-decimal gap-2 pl-5 text-sm marker:text-muted-foreground">
      {steps(address).map((step, index) => (
        <li className="space-y-1.5 pl-1" key={index}>
          {step}
        </li>
      ))}
    </ol>
  );
}

const CODING_AGENTS = ['claude-code', 'codex', 'cursor'];

export const CodingAgentSteps = () =>
  APPS.filter(({ id }) => CODING_AGENTS.includes(id)).map(({ id, name, steps }) => (
    <section className="grid gap-3" key={id}>
      <h3 className="flex items-center gap-2 font-medium">
        <AppIcon app={id} />
        {name}
      </h3>
      <StepList steps={steps} />
    </section>
  ));

export function SetupSteps() {
  const [appId, setAppId] = useState<string>(APPS[0].id);
  const address = useMcpAddress()!;
  const { steps } = APPS.find(({ id }) => id === appId)!;

  return (
    <>
      <Select onValueChange={setAppId} value={appId}>
        <SelectTrigger aria-label="Steps for">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {APPS.map(({ id, name }) => (
            <SelectItem key={id} value={id}>
              <span className="flex items-center gap-2">
                <AppIcon app={id} />
                {name}
              </span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <StepList steps={steps} />
      <p className="text-sm text-muted-foreground">This address works with any agent that supports MCP and can log in by itself.</p>
      <CopyLine label="the address">{address}</CopyLine>
    </>
  );
}
