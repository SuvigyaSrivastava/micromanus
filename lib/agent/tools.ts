// Agent tools: web_search (Brave), fetch_page, generate_pdf

export const TOOL_DEFINITIONS = [
  {
    type: "function" as const,
    function: {
      name: "web_search",
      description:
        "Search the web for current information. Returns titles, URLs and snippets. Use multiple focused queries for thorough research.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "The search query" },
        },
        required: ["query"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "fetch_page",
      description:
        "Fetch a web page and return its readable text content (truncated). Use after web_search to read promising sources in depth.",
      parameters: {
        type: "object",
        properties: {
          url: { type: "string", description: "The full URL to fetch" },
        },
        required: ["url"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "generate_pdf",
      description:
        "Generate a downloadable PDF report from markdown content. Use when the user asks for a report/document, or when a research answer deserves a formal deliverable. Returns a public URL.",
      parameters: {
        type: "object",
        properties: {
          title: { type: "string", description: "Report title" },
          markdown: {
            type: "string",
            description: "Full report content in markdown (headings, lists, paragraphs).",
          },
        },
        required: ["title", "markdown"],
      },
    },
  },
];

// In-memory search cache (per serverless instance, 10 min TTL).
// Deliberate choice over Redis: the app's latency is LLM-bound, and an
// extra infra dependency is risk without measurable gain at this scale.
const searchCache = new Map<string, { at: number; result: string }>();
const SEARCH_TTL_MS = 10 * 60 * 1000;

export async function webSearch(query: string): Promise<string> {
  const cacheKey = query.trim().toLowerCase();
  const hit = searchCache.get(cacheKey);
  if (hit && Date.now() - hit.at < SEARCH_TTL_MS) return hit.result;
  const result = await webSearchUncached(query);
  if (!result.startsWith("Search failed")) {
    searchCache.set(cacheKey, { at: Date.now(), result });
  }
  return result;
}

async function webSearchUncached(query: string): Promise<string> {
  // Prefer Serper.dev (free, no card); fall back to Brave if configured.
  if (process.env.SERPER_API_KEY) {
    const res = await fetch("https://google.serper.dev/search", {
      method: "POST",
      headers: {
        "X-API-KEY": process.env.SERPER_API_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ q: query, num: 6 }),
    });
    if (!res.ok) return `Search failed (${res.status}). Try a different query.`;
    const data = await res.json();
    const results = (data.organic || []).slice(0, 6).map((r: any, i: number) =>
      `${i + 1}. ${r.title}\n   URL: ${r.link}\n   ${r.snippet || ""}`
    );
    if (!results.length) return "No results found.";
    return results.join("\n\n");
  }

  const res = await fetch(
    `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(query)}&count=6`,
    {
      headers: {
        Accept: "application/json",
        "X-Subscription-Token": process.env.BRAVE_SEARCH_API_KEY!,
      },
    }
  );
  if (!res.ok) return `Search failed (${res.status}). Try a different query.`;
  const data = await res.json();
  const results = (data.web?.results || []).slice(0, 6).map((r: any, i: number) =>
    `${i + 1}. ${r.title}\n   URL: ${r.url}\n   ${r.description?.replace(/<[^>]+>/g, "") || ""}`
  );
  if (!results.length) return "No results found.";
  return results.join("\n\n");
}

export async function fetchPage(url: string): Promise<string> {
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; MicroManus/1.0)" },
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) return `Failed to fetch page (HTTP ${res.status}).`;
    const html = await res.text();
    // strip scripts/styles/tags to readable text
    const text = html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<nav[\s\S]*?<\/nav>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/\s+/g, " ")
      .trim();
    return text.slice(0, 4000) || "Page had no readable text.";
  } catch (e: any) {
    return `Failed to fetch page: ${e.message}`;
  }
}
