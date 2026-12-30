import { verify } from '@octokit/webhooks-methods';
import { z } from 'zod';
import { hideValues } from '../../db/hide-values';
import { saveSponsorEvent } from '../../plan';

const eventSchema = z.object({
  action: z.enum(['created', 'tier_changed', 'pending_cancellation', 'cancelled', 'edited', 'pending_tier_change']),
  effective_date: z.coerce.date().optional(),
  sponsorship: z.object({
    sponsor: z.object({ id: z.number().int().positive() }),
    tier: z.object({ monthly_price_in_cents: z.number().int().nonnegative(), is_one_time: z.boolean() }),
  }),
});

const answer = (status: number, text?: string) => new Response(text, { status });

function parseEvent(body: string) {
  try {
    return eventSchema.safeParse(JSON.parse(body)).data;
  } catch {
    return undefined;
  }
}

export async function POST(request: Request) {
  const secret = process.env.GITHUB_WEBHOOK_SECRET;
  if (!secret) return answer(503, 'Set GITHUB_WEBHOOK_SECRET on the server to receive sponsorships.');

  const body = await request.text();
  const signature = request.headers.get('x-hub-signature-256');
  if (!body || !signature || !(await verify(secret, body, signature))) return answer(401);
  if (request.headers.get('x-github-event') !== 'sponsorship') return answer(204);

  const event = parseEvent(body);
  const deliveryId = request.headers.get('x-github-delivery');
  if (!event || !deliveryId) return answer(400, 'This is not a sponsorship event we know.');
  if (event.action === 'edited' || event.action === 'pending_tier_change') return answer(204);

  const { sponsor, tier } = event.sponsorship;
  try {
    await saveSponsorEvent(deliveryId, {
      gitHubId: sponsor.id,
      change: event.action,
      cents: tier.monthly_price_in_cents,
      isOneTime: tier.is_one_time,
      endsAt: event.effective_date,
    });
  } catch (error) {
    console.error('[sponsors]', hideValues(error));
    return answer(500);
  }
  return answer(204);
}
