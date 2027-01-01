import { pluralize, succeed, type CommandContext, type CommandResult } from '../commands/command';
import type { Folder } from './folder';

interface AppTool {
  name: string;
  input: string;
  access: string;
  title: string;
}

export interface ConnectedApp {
  id: string;
  name: string;
  status: string;
  addresses?: string[];
  tools: AppTool[];
}

export interface ConnectorSource {
  list: () => Promise<ConnectedApp[]>;
  readInput: (app: string, tool: string) => Promise<string>;
}

const HOW_TO_READ = '? may be left out. … more in cat connectors/<app>/<tool>. Act with use_connector.';

const describeTool = ({ name, input, access, title }: AppTool) => `${name}(${input})  ${access}  ${title}`;

const describeSource = (addresses: string[]) =>
  addresses.length > 0 ? [`When an answer leaves out the web address, write ${addresses.join(' or ')}`] : [];

const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

function getSource({ connectors }: CommandContext): ConnectorSource {
  if (!connectors) throw new Error('No such folder');
  return connectors;
}

async function findApps([id]: string[], ctx: CommandContext): Promise<ConnectedApp[]> {
  const apps = await getSource(ctx).list();
  const found = id ? apps.filter((app) => app.id === id.toLowerCase()) : apps;
  if (found.length === 0) throw new Error(`No such app. There is ${apps.map((app) => app.id).join(', ')}`);
  return found;
}

async function open(path: string[], ctx: CommandContext): Promise<CommandResult> {
  const apps = await findApps(path, ctx);
  if (path.length === 0) {
    const lines = apps.map(({ id, status }) => `${id} | ${status}`);
    return succeed(lines.join('\n'), { summary: 'Looked at your connected apps' });
  }

  const [{ id, name, status, addresses = [], tools }] = apps;
  const [, toolName, ...rest] = path;
  if (!toolName) {
    const lines = [`${id} | ${status}`, HOW_TO_READ, ...describeSource(addresses), ...tools.map(describeTool)];
    return succeed(lines.join('\n'), { summary: `Looked up what ${name} can do` });
  }
  const tool = tools.find((candidate) => candidate.name === toolName);
  if (!tool || rest.length > 0) throw new Error(`No such tool. cat connectors/${id} lists them`);
  return succeed(await getSource(ctx).readInput(id, tool.name), {
    summary: `Looked up how to ${lowerFirst(tool.title)}`,
  });
}

async function refuseChange(): Promise<never> {
  throw new Error('This folder only shows what each app can do. Use the use_connector tool to act on an app');
}

export const connectors: Folder = {
  list: open,
  read: open,

  async search(path, ctx, words) {
    const pattern = words.join(' ');
    const matches = (await findApps(path, ctx)).flatMap(({ id, tools }) =>
      tools
        .map((tool) => `${id}/${describeTool(tool)}`)
        .filter((line) => line.toLowerCase().includes(pattern.toLowerCase())),
    );
    return succeed(matches.join('\n') || `No tools matching "${pattern}"`, {
      summary: `Found ${pluralize(matches.length, 'action')} for “${pattern}”`,
    });
  },

  append: refuseChange,
  move: refuseChange,
  copy: refuseChange,
};
