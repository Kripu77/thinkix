export function describeLocalTime(): string {
  const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
  const dateAndTime = new Date().toLocaleString('sv-SE', { dateStyle: 'short', timeStyle: 'short' });
  return `${dateAndTime} ${timeZone}`;
}
