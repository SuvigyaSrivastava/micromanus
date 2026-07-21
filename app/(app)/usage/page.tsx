"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { MODELS } from "@/lib/models";

export default function UsagePage() {
  const [threads, setThreads] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/usage")
      .then((r) => r.json())
      .then((d) => {
        setThreads(d.threads || []);
        setLoading(false);
      });
  }, []);

  const totals = threads.reduce(
    (a, t) => ({
      cost: a.cost + t.cost_usd,
      input: a.input + t.input_tokens,
      output: a.output + t.output_tokens,
      cache: a.cache + t.cache_read_tokens,
      runs: a.runs + t.runs,
    }),
    { cost: 0, input: 0, output: 0, cache: 0, runs: 0 }
  );
  const cachePct = totals.input
    ? Math.round((totals.cache / totals.input) * 100)
    : 0;

  const fmt = (n: number) =>
    n >= 1_000_000 ? `${(n / 1_000_000).toFixed(2)}M` :
    n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n);

  return (
    <div className="h-full overflow-y-auto p-4 sm:p-8">
      <div className="max-w-4xl mx-auto">
        <h1 className="text-2xl font-bold text-neutral-100 mb-1">Usage & Costs</h1>
        <p className="text-neutral-500 text-sm mb-8">
          Per-chat spend, split by input / output / cached tokens at the selected
          model's pricing.
        </p>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-8">
          {[
            { label: "Total spend", value: `$${totals.cost.toFixed(4)}`, accent: true },
            { label: "Research runs", value: String(totals.runs) },
            { label: "Input tokens", value: fmt(totals.input) },
            { label: "Output tokens", value: fmt(totals.output) },
            { label: "Cache hit rate", value: `${cachePct}%`, green: true },
          ].map((c) => (
            <div key={c.label} className="glass p-4">
              <p className="text-xs text-neutral-500">{c.label}</p>
              <p
                className={`text-lg font-semibold mt-1 ${
                  c.accent ? "text-accent" : c.green ? "text-emerald-400" : "text-neutral-100"
                }`}
              >
                {c.value}
              </p>
            </div>
          ))}
        </div>

        {loading ? (
          <p className="text-neutral-500 text-sm">Loading…</p>
        ) : threads.length === 0 ? (
          <p className="text-neutral-500 text-sm">
            No chats yet — <Link href="/chat" className="text-accent underline">start a research run</Link>.
          </p>
        ) : (
          <div className="glass overflow-x-auto">
            <table className="w-full text-sm min-w-[640px]">
              <thead>
                <tr className="text-left text-xs text-neutral-500 border-b border-surface-border">
                  <th className="px-4 py-3 font-medium">Chat</th>
                  <th className="px-3 py-3 font-medium">Model</th>
                  <th className="px-3 py-3 font-medium text-right">Runs</th>
                  <th className="px-3 py-3 font-medium text-right">Input</th>
                  <th className="px-3 py-3 font-medium text-right">Output</th>
                  <th className="px-3 py-3 font-medium text-right">Cached</th>
                  <th className="px-4 py-3 font-medium text-right">Cost</th>
                </tr>
              </thead>
              <tbody>
                {threads.map((t) => {
                  const modelLabel = t.models
                    .map((id: string) => MODELS.find((m) => m.id === id)?.label || id)
                    .join(", ");
                  return (
                    <tr
                      key={t.id}
                      className="border-b border-surface-border/50 hover:bg-white/[0.02]"
                    >
                      <td className="px-4 py-3">
                        <Link
                          href={`/chat?thread=${t.id}`}
                          className="text-neutral-200 hover:text-accent truncate block max-w-[240px]"
                          title={t.title}
                        >
                          {t.title}
                        </Link>
                        <span className="text-[11px] text-neutral-600">
                          {new Date(t.created_at).toLocaleDateString()}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-neutral-400 text-xs">{modelLabel || "—"}</td>
                      <td className="px-3 py-3 text-right text-neutral-300">{t.runs}</td>
                      <td className="px-3 py-3 text-right text-neutral-300">{fmt(t.input_tokens)}</td>
                      <td className="px-3 py-3 text-right text-neutral-300">{fmt(t.output_tokens)}</td>
                      <td className="px-3 py-3 text-right text-emerald-400">{fmt(t.cache_read_tokens)}</td>
                      <td className="px-4 py-3 text-right text-accent font-medium">
                        ${t.cost_usd.toFixed(4)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
