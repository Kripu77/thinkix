export interface WebSearchResult {
  title: string;
  url: string;
  summary: string;
  publishedDate?: string;
  author?: string;
}

interface ExaSearchResult {
  title?: string;
  url: string;
  text?: string;
  publishedDate?: string;
  author?: string;
}

interface ExaSearchResponse {
  results?: ExaSearchResult[];
}

export interface WebSearchToolOutput {
  query: string;
  count: number;
  results: WebSearchResult[];
  error?: string;
}

const SEARCH_TIMEOUT = 15_000;
const MAX_SUMMARY_LENGTH = 300;

export async function webSearch(
  query: string,
  numResults: number = 5,
): Promise<WebSearchToolOutput> {
  const failed = (error: string): WebSearchToolOutput => ({ query, count: 0, results: [], error });

  const apiKey = process.env.EXA_API_KEY;
  if (!apiKey) return failed('EXA_API_KEY is not configured on the server.');

  try {
    const response = await fetch('https://api.exa.ai/search', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
      },
      body: JSON.stringify({
        query,
        numResults,
        type: 'auto',
        contents: { text: { maxCharacters: MAX_SUMMARY_LENGTH } },
      }),
      signal: AbortSignal.timeout(SEARCH_TIMEOUT),
    });

    if (!response.ok) {
      return failed(`Exa API error: ${response.status} ${response.statusText}`);
    }

    const data = (await response.json()) as ExaSearchResponse;
    const results = (data.results ?? []).map(
      ({ title, url, text = '', publishedDate, author }): WebSearchResult => ({
        title: title || 'Untitled',
        url,
        summary: text.slice(0, MAX_SUMMARY_LENGTH),
        publishedDate,
        author,
      }),
    );
    return { query, count: results.length, results };
  } catch (err) {
    return failed(`Web search failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}
