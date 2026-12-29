const UNITS = [
  ['day', 86_400_000],
  ['hour', 3_600_000],
  ['minute', 60_000],
] as const;
const MAX_RELATIVE_DAYS = 7;
const relativeTime = new Intl.RelativeTimeFormat('en', { style: 'narrow' });

export function formatAge(date: Date, now = Date.now()): string {
  const age = now - date.getTime();
  const [unit, size] = UNITS.find(([, length]) => age >= length) ?? [];
  if (!unit) return 'now';

  const count = Math.floor(age / size);
  if (unit === 'day' && count > MAX_RELATIVE_DAYS) {
    return date.toLocaleDateString('en', { month: 'short', day: 'numeric' });
  }
  return relativeTime.format(-count, unit);
}
