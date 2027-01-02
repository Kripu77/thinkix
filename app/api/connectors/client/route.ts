import { readRedirectUrl } from '../login';

export function GET() {
  const site = process.env.BETTER_AUTH_URL;
  return Response.json({
    client_id: new URL('/api/connectors/client', site).href,
    client_name: 'Thinkix',
    client_uri: new URL('/', site).href,
    logo_uri: new URL('/logo.png', site).href,
    redirect_uris: [readRedirectUrl()],
    grant_types: ['authorization_code', 'refresh_token'],
    response_types: ['code'],
    token_endpoint_auth_method: 'none',
  });
}
