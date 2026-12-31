export const UNUSED_DAYS = 14;
export const WARN_DAYS = 3;

export type Access = 'read' | 'write';
export type Action = 'search' | 'list' | 'open' | 'person' | 'edit' | 'comment';
export type ConnectorId = 'github';

export interface ConnectorTool {
  name: string;
  title: string;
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
      { name: 'search_repositories', title: 'Find repositories', access: 'read', action: 'search' },
      { name: 'get_repository_tree', title: 'List files', access: 'read', action: 'list' },
      { name: 'get_file_contents', title: 'Open a file', access: 'read', action: 'open' },
      { name: 'search_code', title: 'Search code', access: 'read', action: 'search' },
      { name: 'list_issues', title: 'List issues', access: 'read', action: 'list' },
      { name: 'search_issues', title: 'Search issues', access: 'read', action: 'search' },
      { name: 'issue_read', title: 'Open an issue', access: 'read', action: 'open' },
      { name: 'list_pull_requests', title: 'List pull requests', access: 'read', action: 'list' },
      { name: 'pull_request_read', title: 'Open a pull request', access: 'read', action: 'open' },
      { name: 'list_commits', title: 'List commits', access: 'read', action: 'list' },
      { name: 'get_me', title: 'See who you are', access: 'read', action: 'person' },
    ],
  },
];

export const findConnector = (id: string) => CATALOG.find((connector) => connector.id === id);
