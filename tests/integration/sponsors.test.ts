// @vitest-environment jsdom
import { randomInt, randomUUID } from 'node:crypto';
import { sign } from '@octokit/webhooks-methods';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST } from '@/app/api/webhooks/github/route';
import { account, user } from '@/app/api/db/auth-schema';
import { connectDatabase } from '@/app/api/db/client';
import { plans } from '@/app/api/db/plan-schema';
import { findPro, readSupport, saveSponsor } from '@/app/api/plan';

const SECRET = 'only-for-tests';
const FIVE_DOLLARS = 500;

interface Sending {
  action?: string;
  cents?: number;
  isOneTime?: boolean;
  effectiveDate?: string;
  delivery?: string;
  signature?: string;
}

const getGitHubId = vi.fn<() => number>();
const becomeSomeoneNew = () => getGitHubId.mockReturnValue(randomInt(1, 2 ** 40));

async function send({ action = 'created', cents = FIVE_DOLLARS, isOneTime = false, effectiveDate, delivery = randomUUID(), signature }: Sending) {
  const body = JSON.stringify({
    action,
    effective_date: effectiveDate,
    sponsorship: { sponsor: { id: getGitHubId() }, tier: { monthly_price_in_cents: cents, is_one_time: isOneTime } },
  });
  const headers = {
    'x-github-event': 'sponsorship',
    'x-github-delivery': delivery,
    'x-hub-signature-256': signature ?? (await sign(SECRET, body)),
  };
  return (await POST(new Request('http://localhost/api/webhooks/github', { method: 'POST', headers, body }))).status;
}

async function join(): Promise<string> {
  const id = randomUUID();
  await connectDatabase().insert(user).values({ id, name: 'Sam', email: `${id}@example.com` });
  await connectDatabase().insert(account).values({ id, userId: id, providerId: 'github', accountId: String(getGitHubId()) });
  return id;
}

const readPlans = () => connectDatabase().select().from(plans).where(eq(plans.ownerId, String(getGitHubId())));

describe.skipIf(!process.env.TEST_DATABASE_URL)('sponsors', () => {
  beforeAll(() => {
    vi.stubEnv('DATABASE_URL', process.env.TEST_DATABASE_URL);
    vi.stubEnv('GITHUB_WEBHOOK_SECRET', SECRET);
  });
  beforeEach(() => {
    vi.stubEnv('PRO_OPEN', 'true');
    becomeSomeoneNew();
  });
  afterAll(() => {
    vi.unstubAllEnvs();
  });

  it('refuses a forged event and saves nothing', async () => {
    expect(await send({ signature: await sign('guess', 'body') })).toBe(401);
    expect(await readPlans()).toEqual([]);
  });

  it('finds the sponsorship of someone who joins later, and nobody else', async () => {
    expect(await send({})).toBe(204);
    const sponsor = await join();
    becomeSomeoneNew();
    const other = await join();

    expect(await findPro(sponsor)).toMatchObject({ payer: expect.stringMatching(/^sponsor:/) });
    expect(await readSupport(sponsor)).toMatchObject({ hasGitHub: true, isSupporter: true, pro: { source: 'sponsor', state: 'active' } });
    expect(await findPro(other)).toBeUndefined();
    expect(await readSupport(other)).toEqual({ hasGitHub: true, isSupporter: false });
  });

  it('keeps Pro hidden until it opens, badge aside', async () => {
    await send({});
    const id = await join();
    vi.stubEnv('PRO_OPEN', '');
    expect(await findPro(id)).toBeUndefined();
    expect(await readSupport(id)).toMatchObject({ isSupporter: true });
  });

  it.each([
    ['less than US$5 a month', { cents: 499 }],
    ['a one-time gift', { cents: 10_000, isOneTime: true }],
  ])('gives the badge but not Pro for %s', async (_name, payment) => {
    await send(payment);
    const id = await join();
    expect(await readSupport(id)).toMatchObject({ isSupporter: true });
    expect(await findPro(id)).toBeUndefined();
  });

  it('never lets a gift replace a monthly sponsorship', async () => {
    await send({});
    await send({ isOneTime: true });
    expect(await findPro(await join())).toBeDefined();
  });

  it('checks the amount again when it changes, and keeps the day Pro was first paid', async () => {
    await send({ cents: 200 });
    const id = await join();
    await send({ action: 'tier_changed', cents: 500 });
    const first = await findPro(id);
    await send({ action: 'tier_changed', cents: 2500 });
    expect(first).toBeDefined();
    expect(await findPro(id)).toEqual(first);
    await send({ action: 'tier_changed', cents: 200 });
    expect(await findPro(id)).toBeUndefined();
  });

  it('keeps Pro until the paid time ends, then takes away Pro and the badge', async () => {
    await send({});
    const id = await join();
    const tomorrow = new Date(Date.now() + 86_400_000).toISOString();
    await send({ action: 'pending_cancellation', effectiveDate: tomorrow });
    expect(await findPro(id)).toBeDefined();
    await send({ action: 'cancelled' });
    expect(await findPro(id)).toBeUndefined();
    expect(await readSupport(id)).toMatchObject({ isSupporter: false });
  });

  it.each(['tier_changed', 'pending_cancellation'])('is not brought back by a late %s', async (action) => {
    await send({});
    await send({ action: 'cancelled' });
    await send({ action });
    expect(await readPlans()).toMatchObject([{ state: 'ended', proSince: null }]);
  });

  it('comes back when someone who cancelled sponsors again', async () => {
    await send({});
    await send({ action: 'pending_cancellation', effectiveDate: '2020-01-01' });
    const id = await join();
    expect(await findPro(id)).toBeUndefined();
    await send({});
    expect(await findPro(id)).toBeDefined();
  });

  it('rebuilds from the list without undoing a cancellation, and ends what GitHub says is over', async () => {
    await send({ action: 'pending_cancellation', effectiveDate: '2999-01-01' });
    const listed = { gitHubId: getGitHubId(), cents: FIVE_DOLLARS, isOneTime: false };
    await saveSponsor(connectDatabase(), { ...listed, change: 'still_active' });
    expect(await readPlans()).toMatchObject([{ state: 'ending', endsAt: new Date('2999-01-01') }]);
    await saveSponsor(connectDatabase(), { ...listed, change: 'cancelled' });
    expect(await readPlans()).toMatchObject([{ state: 'ended' }]);
  });

  it('takes Pro away in a rebuild when only a gift is left, and keeps the badge', async () => {
    await send({});
    await saveSponsor(connectDatabase(), { gitHubId: getGitHubId(), cents: 10_000, isOneTime: true, change: 'still_active' });
    expect(await readPlans()).toMatchObject([{ state: 'active', proSince: null }]);
  });

  it('does nothing the second time a delivery arrives', async () => {
    const delivery = randomUUID();
    await send({ delivery });
    await send({ action: 'cancelled' });
    expect(await send({ delivery })).toBe(204);
    expect(await readPlans()).toMatchObject([{ state: 'ended', proSince: null }]);
  });

  it('asks to be sent again when it could not save', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const save = vi.spyOn(connectDatabase(), 'transaction').mockRejectedValueOnce(new Error('lost'));
    const delivery = randomUUID();
    expect(await send({ delivery })).toBe(500);
    expect(await send({ delivery })).toBe(204);
    expect(await readPlans()).toHaveLength(1);
    save.mockRestore();
    log.mockRestore();
  });
});
