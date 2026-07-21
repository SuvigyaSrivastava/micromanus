// Supported models, their providers, endpoints, context windows,
// and pricing (USD per 1M tokens). Pricing as of mid-2026 published rates.

export type Provider = "openai" | "anthropic" | "kimi" | "google" | "groq";

export interface ModelInfo {
  id: string; // model id sent to the API
  label: string;
  provider: Provider;
  contextWindow: number;
  pricing: {
    input: number; // $ per 1M input tokens (uncached)
    output: number; // $ per 1M output tokens
    cacheRead: number; // $ per 1M cached/read input tokens
  };
}

export const PROVIDER_BASE_URLS: Record<Provider, string> = {
  openai: "https://api.openai.com/v1",
  // Anthropic's OpenAI-compatible endpoint
  anthropic: "https://api.anthropic.com/v1",
  // Moonshot AI (Kimi) OpenAI-compatible endpoint
  kimi: "https://api.moonshot.ai/v1",
  // Google Gemini OpenAI-compatible endpoint (free tier available)
  google: "https://generativelanguage.googleapis.com/v1beta/openai/",
  // Groq (free tier, no card) — hosts Kimi K2 at very high speed
  groq: "https://api.groq.com/openai/v1",
};

export const PROVIDER_LABELS: Record<Provider, string> = {
  openai: "OpenAI",
  anthropic: "Anthropic (Claude)",
  kimi: "Moonshot (Kimi)",
  google: "Google (Gemini)",
  groq: "Groq (free tier)",
};

export const MODELS: ModelInfo[] = [
  {
    id: "gpt-4o",
    label: "GPT-4o",
    provider: "openai",
    contextWindow: 128_000,
    pricing: { input: 2.5, output: 10, cacheRead: 1.25 },
  },
  {
    id: "gpt-4o-mini",
    label: "GPT-4o mini",
    provider: "openai",
    contextWindow: 128_000,
    pricing: { input: 0.15, output: 0.6, cacheRead: 0.075 },
  },
  {
    id: "claude-sonnet-4-5",
    label: "Claude Sonnet 4.5",
    provider: "anthropic",
    contextWindow: 200_000,
    pricing: { input: 3, output: 15, cacheRead: 0.3 },
  },
  {
    id: "gemini-flash-latest",
    label: "Gemini Flash (latest)",
    provider: "google",
    contextWindow: 1_000_000,
    pricing: { input: 0.3, output: 2.5, cacheRead: 0.075 },
  },
  {
    id: "openai/gpt-oss-120b",
    label: "GPT-OSS 120B (via Groq)",
    provider: "groq",
    contextWindow: 131_072,
    pricing: { input: 0.15, output: 0.75, cacheRead: 0.075 },
  },
  {
    id: "kimi-k2-0711-preview",
    label: "Kimi K2",
    provider: "kimi",
    contextWindow: 128_000,
    pricing: { input: 0.6, output: 2.5, cacheRead: 0.15 },
  },
];

export function getModel(id: string): ModelInfo | undefined {
  return MODELS.find((m) => m.id === id);
}

export function computeCostUsd(
  modelId: string,
  inputTokens: number,
  outputTokens: number,
  cacheReadTokens: number
): number {
  const m = getModel(modelId);
  if (!m) return 0;
  const uncachedInput = Math.max(0, inputTokens - cacheReadTokens);
  return (
    (uncachedInput * m.pricing.input +
      cacheReadTokens * m.pricing.cacheRead +
      outputTokens * m.pricing.output) /
    1_000_000
  );
}
