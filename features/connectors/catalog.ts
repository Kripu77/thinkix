export const UNUSED_DAYS = 14;
export const WARN_DAYS = 3;

export type Access = 'read' | 'write';
export type Action = 'search' | 'list' | 'open' | 'person' | 'edit' | 'comment';
export type ConnectorId = 'github' | 'linear' | 'notion' | 'jira' | 'confluence' | 'granola' | 'posthog';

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
  limits?: Record<string, object | false>;
  describe: (input: Record<string, unknown>, answer?: string) => WriteWords;
}

export type ConnectorTool = ReadTool | WriteTool;

export interface Connector {
  id: ConnectorId;
  name: string;
  about: string;
  read: string;
  write?: string;
  isHeldByUs: boolean;
  heldBy: string;
  afterDisconnect: string;
  place: { title: string; text?: string };
  source: string;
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

const ONLY_AN_ISSUE = {
  type: 'object',
  properties: { type: { const: 'Issue' }, id: { type: 'string' } },
  required: ['type', 'id'],
  additionalProperties: false,
};

const TEXT = { type: 'string' };

const ONLY_NEW_PAGES = {
  type: 'array',
  minItems: 1,
  maxItems: 100,
  items: {
    type: 'object',
    properties: { properties: { type: 'object' }, content: TEXT, template_id: TEXT, icon: TEXT, cover: TEXT },
    additionalProperties: false,
  },
};

const ONLY_A_PLACE = {
  type: 'object',
  properties: { page_id: TEXT, database_id: TEXT, data_source_id: TEXT, teamspace_id: TEXT },
  minProperties: 1,
  additionalProperties: false,
};

const ONLY_THE_CONTENT = { type: 'string', enum: ['update_properties', 'update_content', 'replace_content', 'insert_content'] };

const nameIssue = (answer = '') => /(?:\/issue\/|^\s*identifier: )([A-Z0-9]+-\d+)/m.exec(answer)?.[1] ?? 'an issue';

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
    place: { title: 'Repositories' },
    source: 'owner/repo#12 for an issue or pull request, owner/repo/src/login.ts for a file or folder',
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
  {
    id: 'linear',
    name: 'Linear',
    about: 'Issues, projects and cycles',
    read: 'Look at issues, projects, cycles and documents.',
    write: 'Also create, edit and comment on issues.',
    isHeldByUs: false,
    heldBy: 'Linear itself holds the assistant to this.',
    afterDisconnect: 'Linear is told to end the login too.',
    place: { title: 'Teams', text: 'Every team you can see' },
    source: 'KRI-5',
    tools: [
      {
        name: 'SearchEntities',
        input: 'queries, entityType=Combined|Issue|Project|…, includeArchived?, …',
        title: 'Search',
        done: 'Searched',
        access: 'read',
        action: 'search',
      },
      {
        name: 'RetrieveEntities',
        input: 'entities, selectByType?',
        title: 'Open an issue, project or document',
        done: 'Opened what it found',
        access: 'read',
        action: 'open',
      },
      {
        name: 'ListIssues',
        input: 'view, filter?, limit?, orderBy?=manual|updatedAt|createdAt|priority, …',
        title: 'List issues',
        done: 'Read the issues',
        access: 'read',
        action: 'list',
      },
      {
        name: 'ListProjects',
        input: 'view, filter?, limit?, …',
        title: 'List projects',
        done: 'Read the projects',
        access: 'read',
        action: 'list',
      },
      {
        name: 'ListCycles',
        input: 'team?, limit?, orderBy?=startsAt|endsAt|number, …',
        title: 'List cycles',
        done: 'Read the cycles',
        access: 'read',
        action: 'list',
      },
      {
        name: 'ListTeams',
        input: 'query?, limit?, …',
        title: 'List teams',
        done: 'Read the teams',
        access: 'read',
        action: 'list',
      },
      {
        name: 'ListUsers',
        input: 'query?, team?, limit?, …',
        title: 'List people',
        done: 'Read the list of people',
        access: 'read',
        action: 'list',
      },
      {
        name: 'GetCurrentUser',
        input: 'select?',
        title: 'See who you are',
        done: 'Checked who you are',
        access: 'read',
        action: 'person',
      },
      {
        name: 'CreateIssue',
        input: 'title, description?, team?, assignee?, project?, state?, priority?, labels?, …',
        title: 'Create an issue',
        covers: 'creating issues',
        limits: { sharedWith: false, delegate: false, synced: false },
        describe: (_, answer) => ({
          ask: 'Create this issue on Linear?',
          yes: 'Create issue',
          no: 'Don’t create',
          done: `Created ${nameIssue(answer)}`,
        }),
        access: 'write',
        action: 'edit',
      },
      {
        name: 'UpdateIssue',
        input: 'issue, title?, description?, state?, assignee?, priority?, …',
        title: 'Edit an issue',
        covers: 'editing issues',
        limits: { sharedWith: false, delegate: false, shouldSyncSlackThread: false, shouldUnsyncSlackThread: false },
        describe: (_, answer) => ({
          ask: 'Change this issue on Linear?',
          yes: 'Change issue',
          no: 'Don’t change',
          done: `Changed ${nameIssue(answer)}`,
        }),
        access: 'write',
        action: 'edit',
      },
      {
        name: 'PostComment',
        input: 'body, target, …',
        title: 'Comment on an issue',
        covers: 'commenting on issues',
        limits: { target: ONLY_AN_ISSUE, addToReview: false },
        describe: (_, answer) => ({
          ask: 'Comment on this issue on Linear?',
          yes: 'Comment',
          no: 'Don’t comment',
          done: `Commented on ${nameIssue(answer)}`,
        }),
        access: 'write',
        action: 'comment',
      },
    ],
  },
  {
    id: 'notion',
    name: 'Notion',
    about: 'Pages and databases',
    read: 'Search and read your pages and databases.',
    write: 'Also create, edit and comment on pages.',
    isHeldByUs: true,
    heldBy: 'Notion has no read-only login, so Thinkix holds the assistant to this.',
    afterDisconnect: 'Notion is told to end the login too. You can also remove Thinkix in Notion’s settings.',
    place: { title: 'Pages', text: 'Every page you can open' },
    source: '7814191c, the first 8 characters of the page id',
    tools: [
      {
        name: 'notion-search',
        input: 'query, page_size?, …',
        title: 'Search',
        done: 'Searched',
        access: 'read',
        action: 'search',
      },
      {
        name: 'notion-fetch',
        input: 'id, …',
        title: 'Open a page or database',
        done: 'Opened a page',
        access: 'read',
        action: 'open',
      },
      {
        name: 'notion-list-pages',
        input: 'source=recent|favorites|shared|private, limit?, …',
        title: 'List pages',
        done: 'Read the list of pages',
        access: 'read',
        action: 'list',
      },
      {
        name: 'notion-query-data-sources',
        input: 'data, …',
        title: 'Read a database',
        done: 'Read a database',
        access: 'read',
        action: 'list',
      },
      {
        name: 'notion-get-comments',
        input: 'page_id, include_resolved?, …',
        title: 'Read comments',
        done: 'Read the comments',
        access: 'read',
        action: 'comment',
      },
      {
        name: 'notion-get-self',
        input: 'workspace?',
        title: 'See who you are',
        done: 'Checked who you are',
        access: 'read',
        action: 'person',
      },
      {
        name: 'notion-create-pages',
        input: 'pages, parent?, …',
        title: 'Create a page',
        covers: 'creating pages',
        limits: { pages: ONLY_NEW_PAGES, parent: ONLY_A_PLACE },
        describe: ({ pages }) => {
          const isOne = !Array.isArray(pages) || pages.length === 1;
          const what = isOne ? 'this page' : `these ${pages.length} pages`;
          const done = isOne ? 'Created a page' : `Created ${pages.length} pages`;
          return { ask: `Create ${what} on Notion?`, yes: isOne ? 'Create page' : 'Create pages', no: 'Don’t create', done };
        },
        access: 'write',
        action: 'edit',
      },
      {
        name: 'notion-update-page',
        input: 'page_id, command=update_properties|update_content|replace_content|insert_content|…, properties?, content?, new_str?, …',
        title: 'Edit a page',
        covers: 'editing pages',
        limits: { command: ONLY_THE_CONTENT, allow_deleting_content: false, is_skill: false },
        describe: () => ({
          ask: 'Change this page on Notion?',
          yes: 'Change page',
          no: 'Don’t change',
          done: 'Changed a page',
        }),
        access: 'write',
        action: 'edit',
      },
      {
        name: 'notion-create-comment',
        input: 'page_id, markdown?, …',
        title: 'Comment on a page',
        covers: 'commenting on pages',
        describe: () => ({
          ask: 'Comment on this page on Notion?',
          yes: 'Comment',
          no: 'Don’t comment',
          done: 'Commented on a page',
        }),
        access: 'write',
        action: 'comment',
      },
    ],
  },
  {
    id: 'jira',
    name: 'Jira',
    about: 'Issues and projects',
    read: 'Search and open issues.',
    isHeldByUs: false,
    heldBy: 'Atlassian itself holds the assistant to this.',
    afterDisconnect: 'Atlassian is told to end the login too.',
    place: { title: 'Site', text: 'The one you choose on Atlassian’s page' },
    source: 'KAN-4',
    tools: [
      {
        name: 'searchJiraIssuesUsingJql',
        input: 'cloudId, jql, maxResults?, view?=compact|evidence|full, nextPageToken?, …',
        title: 'Search issues',
        done: 'Searched issues',
        access: 'read',
        action: 'search',
      },
      {
        name: 'getJiraIssue',
        input: 'cloudId, issueIdOrKey, view?=compact|evidence|full, …',
        title: 'Open an issue',
        done: 'Opened an issue',
        access: 'read',
        action: 'open',
      },
      {
        name: 'getAccessibleAtlassianResources',
        input: '',
        title: 'See your site',
        done: 'Checked your site',
        access: 'read',
        action: 'list',
      },
    ],
  },
  {
    id: 'confluence',
    name: 'Confluence',
    about: 'Pages and spaces',
    read: 'Search and open pages.',
    isHeldByUs: false,
    heldBy: 'Atlassian itself holds the assistant to this.',
    afterDisconnect: 'Atlassian is told to end the login too.',
    place: { title: 'Site', text: 'The one you choose on Atlassian’s page' },
    source: 'the full web address from the answer',
    tools: [
      {
        name: 'searchConfluence',
        input: '…',
        title: 'Search pages',
        done: 'Searched pages',
        access: 'read',
        action: 'search',
      },
      {
        name: 'getConfluenceContent',
        input: '…',
        title: 'Open a page',
        done: 'Opened a page',
        access: 'read',
        action: 'open',
      },
      {
        name: 'getAccessibleAtlassianResources',
        input: '',
        title: 'See your site',
        done: 'Checked your site',
        access: 'read',
        action: 'list',
      },
    ],
  },
  {
    id: 'granola',
    name: 'Granola',
    about: 'Meeting notes',
    read: 'Search and open your meeting notes.',
    isHeldByUs: false,
    heldBy: 'Granola has no read-only login, so Thinkix holds the assistant to this.',
    afterDisconnect: 'Granola is told to end the login too.',
    place: { title: 'Meetings', text: 'Every meeting in your workspace you can open' },
    source: 'the full web address from the answer',
    tools: [
      {
        name: 'search_meetings',
        input: 'keywords?, participant?, from_date?, to_date?, limit?, cursor?, …',
        title: 'Search meetings',
        done: 'Searched meetings',
        access: 'read',
        action: 'search',
      },
      {
        name: 'get_meetings',
        input: 'meeting_ids?, …',
        title: 'Open meetings',
        done: 'Opened meetings',
        access: 'read',
        action: 'open',
      },
      {
        name: 'list_meeting_folders',
        input: 'query?, limit?, offset?',
        title: 'List folders',
        done: 'Read the folders',
        access: 'read',
        action: 'list',
      },
    ],
  },
  {
    id: 'posthog',
    name: 'PostHog',
    about: 'Insights and dashboards',
    read: 'Look at insights and dashboards, and the numbers in them.',
    isHeldByUs: false,
    heldBy: 'PostHog itself holds the assistant to this.',
    afterDisconnect: 'PostHog is told to end the login too.',
    place: { title: 'Project', text: 'The one you choose on PostHog’s page' },
    source: 'the full web address from the answer',
    tools: [
      {
        name: 'insights-list',
        input: 'context, search?, limit?, offset?, …',
        title: 'List insights',
        done: 'Read the list of insights',
        access: 'read',
        action: 'list',
      },
      {
        name: 'insight-query',
        input: 'insightId, context, …',
        title: 'Open an insight',
        done: 'Read an insight',
        access: 'read',
        action: 'open',
      },
      {
        name: 'dashboards-get-all',
        input: 'context, search?, limit?, offset?, …',
        title: 'List dashboards',
        done: 'Read the list of dashboards',
        access: 'read',
        action: 'list',
      },
      {
        name: 'dashboard-get',
        input: 'id=number, context, …',
        title: 'Open a dashboard',
        done: 'Opened a dashboard',
        access: 'read',
        action: 'open',
      },
      {
        name: 'dashboard-insights-run',
        input: 'id=number, context, dashboard_tile_ids?, refresh?=blocking|force_blocking|force_cache, …',
        title: 'Read the numbers on a dashboard',
        done: 'Read the numbers on a dashboard',
        access: 'read',
        action: 'open',
      },
    ],
  },
];

export const findConnector = (id: string) => CATALOG.find((connector) => connector.id === id);

export const findTool = (id: string, name: string) => findConnector(id)?.tools.find((tool) => tool.name === name);
