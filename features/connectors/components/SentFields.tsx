interface SentFieldsProps {
  input: Record<string, unknown>;
  accountName?: string;
}

const toLabel = (name: string) => (name.charAt(0).toUpperCase() + name.slice(1)).replaceAll('_', ' ');

function toText(value: unknown): string {
  if (typeof value === 'string') return value;
  const isWordList = Array.isArray(value) && value.every((item) => typeof item === 'string');
  return isWordList ? value.join(', ') : JSON.stringify(value);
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
