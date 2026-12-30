export interface Month {
  startsAt: Date;
  endsAt: Date;
}

function resetAfter(since: Date, months: number): Date {
  const year = since.getUTCFullYear();
  const month = since.getUTCMonth() + months;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month, Math.min(since.getUTCDate(), lastDay)));
}

export function findMonth(since: Date, now: Date): Month {
  const years = now.getUTCFullYear() - since.getUTCFullYear();
  const months = years * 12 + now.getUTCMonth() - since.getUTCMonth();
  const hasReset = resetAfter(since, months) <= now;
  const current = hasReset ? months : months - 1;
  return { startsAt: resetAfter(since, current), endsAt: resetAfter(since, current + 1) };
}
