import { randomUUID } from 'node:crypto';
import { eq, inArray, sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearPerson, openRequest, readAllowance, type OpenRequest, type Person } from '@/app/api/allowance';
import { MONTHLY_LIMITS } from '@/app/api/allowance/limits';
import type { StepRecord } from '@/app/api/agent/models';
import { aiHolds, aiLedger, aiUsage } from '@/app/api/db/ai-schema';
import { user } from '@/app/api/db/auth-schema';
import { connectDatabase } from '@/app/api/db/client';

const cents = (amount: number) => BigInt(amount * 10_000_000);

const people: string[] = [];
function createId() {
  const id = randomUUID();
  people.push(id);
  return id;
}
async function createMember(): Promise<Person> {
  const id = createId();
  await connectDatabase().insert(user).values({ id, name: 'Sam', email: `${id}@example.com` });
  return { plan: 'free', id, userId: id, since: new Date('2027-01-31T15:00Z') };
}
const createGuest = async (): Promise<Person> => ({ plan: 'guest', id: createId() });

const createRecord = (cost: bigint, changes: Partial<StepRecord> = {}): StepRecord => ({
  step: 1,
  kind: 'model',
  attempt: 1,
  provider: 'anthropic',
  model: 'claude-haiku-5-5',
  tokens: { input: 1000, cacheRead: 200, cacheWrite5m: 30, cacheWrite1h: 4, output: 50 },
  cost,
  priceDate: '2026-12-01',
  outcome: 'finished',
  startedAt: new Date(),
  ...changes,
});

async function open(person: Person, need: bigint): Promise<OpenRequest> {
  const result = await openRequest(person, need);
  if (result.status !== 'open') throw new Error(`The request was ${result.status}`);
  return result.request;
}

async function spend(person: Person, cost: bigint) {
  const request = await open(person, cents(1));
  await request.save([createRecord(cost)]);
  await request.close();
  return readAllowance(person);
}

const readUsed = async (person: Person) => (await readAllowance(person)).used;

describe.skipIf(!process.env.TEST_DATABASE_URL)('the monthly allowance', () => {
  beforeAll(() => {
    vi.stubEnv('DATABASE_URL', process.env.TEST_DATABASE_URL);
  });

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-02-10T12:00Z') });
  });

  afterEach(async () => {
    vi.useRealTimers();
    const wrongTotals = await connectDatabase()
      .select({ id: aiUsage.id })
      .from(aiUsage)
      .leftJoin(aiLedger, eq(aiLedger.usageId, aiUsage.id))
      .where(inArray(aiUsage.personId, people.splice(0)))
      .groupBy(aiUsage.id)
      .having(sql`${aiUsage.used} <> coalesce(sum(${aiLedger.cost}), 0)`);
    expect(wrongTotals).toEqual([]);
  });

  afterAll(() => vi.unstubAllEnvs());

  it('charges once for a row saved twice, one after the other or at once', async () => {
    const person = await createMember();
    const request = await open(person, cents(5));
    const first = createRecord(cents(1));
    const later = [
      createRecord(cents(2), { attempt: 2 }),
      createRecord(cents(3), { kind: 'summary' }),
      createRecord(cents(4), { step: 2 }),
    ];

    await request.save([first], 'reply');
    await Promise.all([request.save([first, ...later]), request.save([first, ...later]), request.save([])]);

    expect(await readUsed(person)).toBe(cents(10));
  });

  it('adds up different rows saved at the same moment', async () => {
    const person = await createMember();
    const request = await open(person, cents(5));
    await Promise.all([1, 2, 3, 4, 5].map((step) => request.save([createRecord(cents(1), { step })])));
    expect(await readUsed(person)).toBe(cents(5));
  });

  it.each([
    ['a member', createMember],
    ['a guest', createGuest],
  ])('lets one tab have the last cents of %s', async (_who, createPerson) => {
    const person = await createPerson();
    const left = cents(1);
    await spend(person, MONTHLY_LIMITS[person.plan] - left);

    const tabs = await Promise.all(Array.from({ length: 5 }, () => openRequest(person, cents(2))));

    const opened = tabs.filter((tab) => tab.status === 'open');
    expect(opened.map((tab) => tab.request.hold)).toEqual([left]);
    expect(tabs.filter((tab) => tab.status === 'busy')).toHaveLength(4);
  });

  it('counts first messages sent at once together', async () => {
    const guest = await createGuest();
    const tabs = await Promise.all(Array.from({ length: 5 }, () => openRequest(guest, cents(4))));
    expect(tabs.map((tab) => tab.status).sort()).toEqual(['busy', 'busy', 'busy', 'open', 'open']);
  });

  it('allows a short message beside a very long chat, but not a second long one', async () => {
    const person = await createMember();
    const long = await open(person, cents(25));

    expect((await open(person, cents(2))).hold).toBe(cents(2));
    expect((await openRequest(person, cents(25))).status).toBe('busy');

    await long.close();
    expect((await open(person, cents(25))).hold).toBe(cents(25));
  });

  it('holds only what a short message needs when the month is nearly full', async () => {
    const person = await createMember();
    await spend(person, cents(30));
    expect((await open(person, cents(2))).hold).toBe(cents(2));
  });

  it('refuses at the limit, and after a last step that went over it', async () => {
    const person = await createMember();
    await spend(person, cents(34));
    const request = await open(person, cents(2));
    await request.save([createRecord(cents(1))]);
    expect((await openRequest(person, cents(2))).status).toBe('used-up');

    await request.save([createRecord(cents(5), { step: 2 })]);
    expect(await openRequest(person, cents(2))).toEqual({
      status: 'used-up',
      allowance: { plan: 'free', limit: cents(35), used: cents(40), resetsAt: new Date('2027-02-28') },
    });
  });

  it('drops a hold left by a crash after six minutes', async () => {
    const person = await createMember();
    await open(person, cents(35));

    vi.setSystemTime(new Date('2027-02-10T12:05:59Z'));
    expect((await openRequest(person, cents(2))).status).toBe('busy');

    vi.setSystemTime(new Date('2027-02-10T12:06:00Z'));
    expect((await open(person, cents(35))).hold).toBe(cents(35));
  });

  it('closes a request twice without touching another one', async () => {
    const person = await createMember();
    const request = await open(person, cents(20));
    await request.close();
    await open(person, cents(20));
    await request.close();
    expect(await readUsed(person)).toBe(BigInt(0));
    expect((await openRequest(person, cents(20))).status).toBe('busy');
  });

  it('starts a fresh month at midnight UTC and keeps a late row in the old one', async () => {
    const person = await createMember();
    vi.setSystemTime(new Date('2027-02-27T23:59Z'));
    const request = await open(person, cents(35));
    await request.save([createRecord(cents(35))]);
    expect((await openRequest(person, cents(2))).status).toBe('used-up');

    vi.setSystemTime(new Date('2027-02-28T00:01Z'));
    await request.save([createRecord(cents(1), { step: 2 })]);
    const [february] = await connectDatabase().select().from(aiUsage).where(eq(aiUsage.personId, person.id));
    expect(february.used).toBe(cents(36));
    expect(await readAllowance(person)).toEqual({
      plan: 'free',
      limit: cents(35),
      used: BigInt(0),
      resetsAt: new Date('2027-03-31'),
    });
    expect((await openRequest(person, cents(2))).status).toBe('open');
  });

  it('counts a guest who comes back from the day of their first message', async () => {
    const guest = await createGuest();
    expect(await readAllowance(guest)).toEqual({ plan: 'guest', limit: cents(10), used: BigInt(0) });

    vi.setSystemTime(new Date('2027-01-31T22:00Z'));
    expect((await spend(guest, cents(3))).resetsAt).toEqual(new Date('2027-02-28'));

    vi.setSystemTime(new Date('2027-03-05T08:00Z'));
    expect(await readAllowance(guest)).toMatchObject({ used: BigInt(0), resetsAt: new Date('2027-03-31') });
    expect(await spend(guest, cents(4))).toMatchObject({ used: cents(4), resetsAt: new Date('2027-03-31') });

    vi.setSystemTime(new Date('2027-04-12T08:00Z'));
    expect((await spend(guest, cents(5))).resetsAt).toEqual(new Date('2027-04-30'));
  });

  it('never brings back a person who was cleared mid-reply', async () => {
    const person = await createMember();
    const request = await open(person, cents(5));
    await request.save([createRecord(cents(1))]);
    await clearPerson(person.id);

    const replyId = randomUUID();
    await request.save([createRecord(cents(2), { step: 2 })], replyId);
    await request.close();

    const database = connectDatabase();
    expect(await database.select().from(aiUsage).where(eq(aiUsage.personId, person.id))).toEqual([]);
    const [{ usageId }] = await database.select().from(aiLedger).where(eq(aiLedger.replyId, replyId));
    const [usage] = await database.select().from(aiUsage).where(eq(aiUsage.id, usageId));
    expect(usage).toMatchObject({ personId: null, used: cents(3) });
    expect(await database.select().from(aiHolds).where(eq(aiHolds.usageId, usageId))).toEqual([]);
  });

  it('counts Pro against whoever pays, so neither a new account nor a pause buys a second month', async () => {
    const payer = createId();
    const createPro = async (since: string): Promise<Person> => {
      const { id } = await createMember();
      return { plan: 'pro', id: payer, userId: id, name: 'Ada', since: new Date(since) };
    };
    await spend(await createPro('2027-02-05'), cents(200));
    const returned = await createPro('2027-02-10');
    expect(await readAllowance(returned)).toMatchObject({ used: cents(200), resetsAt: new Date('2027-03-05') });

    vi.setSystemTime(new Date('2027-03-05'));
    expect((await spend(returned, cents(1))).resetsAt).toEqual(new Date('2027-03-10'));
  });

  it('starts the next Pro month only once it is paid', async () => {
    const { id } = await createMember();
    const createPro = (paidUntil: string): Person => (
      { plan: 'pro', id, userId: id, name: 'Ada', since: new Date('2027-02-05T15:00Z'), paidUntil: new Date(paidUntil) }
    );
    const unpaid = createPro('2027-03-05T15:00Z');
    await spend(unpaid, cents(200));

    for (const later of ['2027-03-05T08:00Z', '2027-03-15T08:00Z']) {
      vi.setSystemTime(new Date(later));
      expect((await readAllowance(unpaid)).used).toBe(cents(200));
    }
    expect((await readAllowance(createPro('2027-04-05T15:00Z'))).used).toBe(BigInt(0));
  });

  it('opens nothing for an account that was deleted after it was read', async () => {
    const person = await createMember();
    await connectDatabase().delete(user).where(eq(user.id, person.id));
    await expect(openRequest(person, cents(1))).rejects.toThrow('deleted');
    expect(await connectDatabase().select().from(aiUsage).where(eq(aiUsage.personId, person.id))).toEqual([]);
  });

  it('refuses to change or delete a ledger row', async () => {
    const database = connectDatabase();
    const refusal = { cause: { message: expect.stringContaining('never changed') } };
    await expect(database.update(aiLedger).set({ cost: BigInt(0) })).rejects.toMatchObject(refusal);
    await expect(database.delete(aiLedger)).rejects.toMatchObject(refusal);
  });
});
