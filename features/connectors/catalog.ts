export const UNUSED_DAYS = 14;
export const WARN_DAYS = 3;

export type Access = 'read' | 'write';
export type Action = 'search' | 'list' | 'open' | 'person' | 'edit' | 'comment';
export type ConnectorId = 'github';

interface Tool {
  name: string;
  input: string;
  title: string;
  action: Action;
}

export interface ReadTool extends Tool {
  access: 'read';
  done: string;
}

export interface WriteWords {
  ask: string;
  yes: string;
  no: string;
  done: string;
}

export interface WriteTool extends Tool {
  access: 'write';
  covers: string;
  describe: (input: Record<string, unknown>, answer?: string) => WriteWords;
}

export type ConnectorTool = ReadTool | WriteTool;

export interface Connector {
  id: ConnectorId;
  name: string;
  about: string;
  read: string;
  write: string;
  isHeldByUs: boolean;
  heldBy: string;
  afterDisconnect: string;
  tools: ConnectorTool[];
}

function describeIssueWrite({ method, issue_number: number }: Record<string, unknown>, answer = ''): WriteWords {
  if (method === 'update') {
    return { ask: `Change issue ${number} on GitHub?`, yes: 'Change issue', no: 'Don’t change', done: `Changed issue ${number}` };
  }
  const opened = /\/issues\/(\d+)/.exec(answer)?.[1];
  const done = opened ? `Opened issue ${opened}` : 'Opened an issue';
  return { ask: 'Open this issue on GitHub?', yes: 'Open issue', no: 'Don’t open', done };
}

export const CATALOG: Connector[] = [
  {
    id: 'github',
    name: 'GitHub',
    about: 'Repositories, files, issues and pull requests',
    read: 'Look at files, issues and pull requests in the repositories you choose.',
    write: 'Also open, edit and comment on issues. Never code or settings.',
    isHeldByUs: true,
    heldBy: 'GitHub’s own page asks for both. Thinkix holds the assistant to your choice.',
    afterDisconnect: 'GitHub is told to end the login too.',
    tools: [
      {
        name: 'search_repositories',
        input: 'query, sort?, …',
        title: 'Find repositories',
        done: 'Searched repositories',
        access: 'read',
        action: 'search',
      },
      {
        name: 'get_repository_tree',
        input: 'owner, repo, tree_sha?, path_filter?, recursive?',
        title: 'List files',
        done: 'Read the list of files',
        access: 'read',
        action: 'list',
      },
      {
        name: 'get_file_contents',
        input: 'owner, repo, path?, ref?, …',
        title: 'Open a file',
        done: 'Opened a file',
        access: 'read',
        action: 'open',
      },
      {
        name: 'search_code',
        input: 'query, …',
        title: 'Search code',
        done: 'Searched code',
        access: 'read',
        action: 'search',
      },
      {
        name: 'list_issues',
        input: 'owner, repo, state?=OPEN|CLOSED, labels?, …',
        title: 'List issues',
        done: 'Read the issues',
        access: 'read',
        action: 'list',
      },
      {
        name: 'search_issues',
        input: 'query, owner?, repo?, …',
        title: 'Search issues',
        done: 'Searched issues',
        access: 'read',
        action: 'search',
      },
      {
        name: 'issue_read',
        input: 'method=get|get_comments|…, owner, repo, issue_number, …',
        title: 'Open an issue',
        done: 'Read issue {issue_number}',
        access: 'read',
        action: 'open',
      },
      {
        name: 'list_pull_requests',
        input: 'owner, repo, state?=open|closed|all, …',
        title: 'List pull requests',
        done: 'Read the pull requests',
        access: 'read',
        action: 'list',
      },
      {
        name: 'pull_request_read',
        input: 'method=get|get_diff|get_files|…, owner, repo, pullNumber, …',
        title: 'Open a pull request',
        done: 'Read pull request {pullNumber}',
        access: 'read',
        action: 'open',
      },
      {
        name: 'list_commits',
        input: 'owner, repo, sha?, path?, …',
        title: 'List commits',
        done: 'Read the commits',
        access: 'read',
        action: 'list',
      },
      {
        name: 'get_me',
        input: '',
        title: 'See who you are',
        done: 'Checked who you are',
        access: 'read',
        action: 'person',
      },
      {
        name: 'issue_write',
        input: 'method=create|update, owner, repo, issue_number?, title?, body?, labels?, state?=open|closed, …',
        title: 'Open or edit an issue',
        covers: 'opening and editing issues',
        describe: describeIssueWrite,
        access: 'write',
        action: 'edit',
      },
      {
        name: 'add_issue_comment',
        input: 'owner, repo, issue_number, body?, …',
        title: 'Comment on an issue',
        covers: 'commenting on issues',
        describe: ({ issue_number: number }) => ({
          ask: `Comment on issue ${number} on GitHub?`,
          yes: 'Comment',
          no: 'Don’t comment',
          done: `Commented on issue ${number}`,
        }),
        access: 'write',
        action: 'comment',
      },
    ],
  },
];

export const findConnector = (id: string) => CATALOG.find((connector) => connector.id === id);

export const findTool = (id: string, name: string) => findConnector(id)?.tools.find((tool) => tool.name === name);
