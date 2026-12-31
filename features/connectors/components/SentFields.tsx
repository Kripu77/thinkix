interface SentFieldsProps {
  input: Record<string, unknown>;
  accountName?: string;
}

function toLabel(name: string): string {
  const words = name.replaceAll('_', ' ').replace(/([a-z])([A-Z])/g, (_, end, start) => `${end} ${start.toLowerCase()}`);
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function toText(value: unknown): string {
  if (value === null || value === '' || (Array.isArray(value) && value.length === 0)) return 'None';
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.map(toText).join(value.every((item) => typeof item === 'string') ? ', ' : '\n\n');
  if (typeof value !== 'object') return String(value);
  return Object.entries(value).map(([name, inner]) => `${toLabel(name)}: ${toText(inner)}`).join('\n');
}

function readFields({ owner, repo, ...rest }: Record<string, unknown>): [string, unknown][] {
  const place: [string, unknown][] = owner && repo ? [['Repository', `${owner}/${repo}`]] : [];
  const others = Object.entries(rest).filter(([name]) => name !== 'method');
  return [...place, ...others.map(([name, value]): [string, unknown] => [toLabel(name), value])];
}

export function SentFields({ input, accountName }: SentFieldsProps) {
  const fields = readFields(input);
  if (accountName) fields.push(['Posted as', accountName]);
  return (
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1">
      {fields.map(([label, value]) => (
        <div className="contents" key={label}>
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="whitespace-pre-wrap text-foreground wrap-anywhere">{toText(value)}</dd>
        </div>
      ))}
    </dl>
  );
}
