export const UNUSED_DAYS = 14;
export const WARN_DAYS = 3;

export type Access = 'read' | 'write';
export type Action = 'search' | 'list' | 'open' | 'person' | 'edit' | 'comment';
export type ConnectorId = 'github';

export interface ConnectorTool {
  name: string;
  input: string;
  title: string;
  done: string;
  access: Access;
  action: Action;
}

export interface Connector {
  id: ConnectorId;
  name: string;
  about: string;
  read: string;
  heldBy: string;
  afterDisconnect: string;
  tools: ConnectorTool[];
}

export const CATALOG: Connector[] = [
  {
    id: 'github',
    name: 'GitHub',
    about: 'Repositories, files, issues and pull requests',
    read: 'Look at files, issues and pull requests in the repositories you choose.',
    heldBy: 'GitHub’s own page also asks to write issues. Thinkix holds the assistant to reading.',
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
    ],
  },
];

export const findConnector = (id: string) => CATALOG.find((connector) => connector.id === id);
