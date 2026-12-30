import { cimd } from '@better-auth/cimd';
import { fetchClientMetadataResource } from '@better-auth/cimd/node';
import { mcp } from '@better-auth/mcp';
import { jwt } from 'better-auth/plugins';

export const READ_SCOPE = 'boards:read';
export const EDIT_SCOPE = 'boards:edit';
// Without offline_access, an app has to log in again every hour.
export const AGENT_SCOPES = [READ_SCOPE, EDIT_SCOPE, 'offline_access'];

export const readMcpAddress = () => `${process.env.BETTER_AUTH_URL}/api/mcp`;

export const createAgentLogin = () => [
  jwt({ disableSettingJwtHeader: true }),
  mcp({
    loginPage: '/sign-in',
    consentPage: '/consent',
    resource: readMcpAddress(),
    scopes: AGENT_SCOPES,
    clientPrivileges: () => false,
  }),
  cimd({ fetchClientMetadataResource, metadataProfile: 'mcp-2026-07-28' }),
];
