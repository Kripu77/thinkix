import type { WebSearchToolOutput } from '@thinkix/ai/tools';

function toWebLink(url: string): URL | null {
  const link = URL.parse(url);
  return link && /^https?:$/.test(link.protocol) ? link : null;
}

export function WebSearchResults({ output }: { output: unknown }) {
  const { results = [] } = (output ?? {}) as Partial<WebSearchToolOutput>;
  if (results.length === 0) return <p className="text-xs text-muted-foreground">No results</p>;

  return (
    <ul className="flex flex-col">
      {results.map(({ title, url, summary }) => {
        const link = toWebLink(url);
        if (!link) return null;
        return (
          <li key={url}>
            <a
              className="flex flex-col gap-0.5 rounded-md px-2 py-1.5 outline-none transition-colors duration-150 hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
              href={link.href}
              rel="noopener noreferrer"
              target="_blank"
            >
              <span className="line-clamp-1 text-xs font-medium text-foreground">{title}</span>
              <span className="text-2xs text-muted-foreground">{link.hostname.replace(/^www\./, '')}</span>
              <span className="line-clamp-2 text-xs text-muted-foreground">{summary}</span>
            </a>
          </li>
        );
      })}
    </ul>
  );
}
