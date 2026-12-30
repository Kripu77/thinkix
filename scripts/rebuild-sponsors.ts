import { execFileSync } from 'node:child_process';
import { drizzle } from 'drizzle-orm/node-postgres';
import { saveSponsor } from '../app/api/plan';

interface Sponsorship {
  isActive: boolean;
  isOneTimePayment: boolean;
  createdAt: string;
  tierSelectedAt: string | null;
  tier: { monthlyPriceInCents: number } | null;
  sponsorEntity: { databaseId: number } | null;
}

const QUERY = `query($endCursor: String) {
  viewer {
    sponsorshipsAsMaintainer(first: 100, after: $endCursor, activeOnly: false, includePrivate: true) {
      pageInfo { hasNextPage endCursor }
      nodes {
        isActive isOneTimePayment createdAt tierSelectedAt
        tier { monthlyPriceInCents }
        sponsorEntity { ... on User { databaseId } ... on Organization { databaseId } }
      }
    }
  }
}`;

interface Page {
  data: { viewer: { sponsorshipsAsMaintainer: { nodes: Sponsorship[] } } };
}

const url = process.env.DATABASE_URL_UNPOOLED;
if (!url) throw new Error('DATABASE_URL_UNPOOLED is not set.');

const pages: Page[] = JSON.parse(
  execFileSync('gh', ['api', 'graphql', '--paginate', '--slurp', '-f', `query=${QUERY}`], { encoding: 'utf8' }),
);
function rank({ isActive, isOneTimePayment }: Sponsorship): number {
  if (isOneTimePayment) return 1;
  return isActive ? 2 : 0;
}

const sponsorships = pages
  .flatMap(({ data }) => data.viewer.sponsorshipsAsMaintainer.nodes)
  .sort((a, b) => rank(a) - rank(b));
const bySponsor = new Map(sponsorships.map((sponsorship) => [sponsorship.sponsorEntity?.databaseId, sponsorship]));

const database = drizzle(url);
await database.transaction(async (tx) => {
  for (const [gitHubId, { isActive, isOneTimePayment, createdAt, tierSelectedAt, tier }] of bySponsor) {
    if (!gitHubId) continue;
    await saveSponsor(tx, {
      gitHubId,
      cents: tier?.monthlyPriceInCents ?? 0,
      isOneTime: isOneTimePayment,
      change: isActive || isOneTimePayment ? 'still_active' : 'cancelled',
      paidAt: new Date(tierSelectedAt ?? createdAt),
    });
  }
});
console.log(`Read ${sponsorships.length} sponsorships.`);
await database.$client.end();
