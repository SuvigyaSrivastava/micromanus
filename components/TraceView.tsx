"use client";
// Agent Trace: waterfall view of every LLM + tool call in a research run.
// Like an APM trace, but for the agent loop.

const KIND_META: Record<string, { label: string; color: string }> = {
  llm: { label: "LLM", color: "#f97316" },
  web_search: { label: "Search", color: "#38bdf8" },
  fetch_page: { label: "Fetch", color: "#a78bfa" },
  generate_pdf: { label: "PDF", color: "#34d399" },
};

export default function TraceView({ steps }: { steps: any[] }) {
  if (!steps?.length) return null;

  const t0 = Math.min(...steps.map((s) => Number(s.started_at)));
  const t1 = Math.max(...steps.map((s) => Number(s.ended_at)));
  const total = Math.max(t1 - t0, 1);

  const totalCost = steps.reduce((a, s) => a + Number(s.cost_usd || 0), 0);
  const totalIn = steps.reduce((a, s) => a + Number(s.input_tokens || 0), 0);
  const totalOut = steps.reduce((a, s) => a + Number(s.output_tokens || 0), 0);
  const totalCache = steps.reduce((a, s) => a + Number(s.cache_read_tokens || 0), 0);
  const cachePct = totalIn ? Math.round((totalCache / totalIn) * 100) : 0;

  return (
    <div className="mt-3 border border-surface-border rounded-xl p-4 bg-black/30">
      <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-neutral-400 mb-3">
        <span><span className="text-neutral-200 font-medium">{steps.length}</span> spans</span>
        <span><span className="text-neutral-200 font-medium">{(total / 1000).toFixed(1)}s</span> total</span>
        <span>cost <span className="text-accent font-medium">${totalCost.toFixed(4)}</span></span>
        <span>tokens <span className="text-neutral-200">{totalIn.toLocaleString()} in / {totalOut.toLocaleString()} out</span></span>
        <span className="text-emerald-400">{cachePct}% cached</span>
      </div>

      <div className="space-y-1">
        {steps.map((s, i) => {
          const meta = KIND_META[s.kind] || { label: s.kind, color: "#888" };
          const left = ((Number(s.started_at) - t0) / total) * 100;
          const width = Math.max(
            ((Number(s.ended_at) - Number(s.started_at)) / total) * 100,
            0.8
          );
          const dur = (Number(s.ended_at) - Number(s.started_at)) / 1000;
          return (
            <div key={i} className="flex items-center gap-2 text-xs group">
              <span
                className="w-14 shrink-0 text-right font-mono"
                style={{ color: meta.color }}
              >
                {meta.label}
              </span>
              <div className="flex-1 h-5 relative bg-white/[0.03] rounded">
                <div
                  className="absolute top-0.5 bottom-0.5 rounded"
                  style={{
                    left: `${left}%`,
                    width: `${width}%`,
                    backgroundColor: meta.color,
                    opacity: 0.85,
                  }}
                />
              </div>
              <span className="w-12 shrink-0 text-neutral-500 font-mono">{dur.toFixed(1)}s</span>
              <span className="w-20 shrink-0 text-neutral-500 font-mono text-right">
                {s.kind === "llm"
                  ? `$${Number(s.cost_usd).toFixed(4)}`
                  : ""}
              </span>
            </div>
          );
        })}
      </div>

      <div className="mt-3 space-y-0.5">
        {steps
          .filter((s) => s.detail && s.kind !== "llm")
          .map((s, i) => (
            <p key={i} className="text-xs text-neutral-500 truncate">
              <span style={{ color: (KIND_META[s.kind] || {}).color }}>
                {(KIND_META[s.kind] || { label: s.kind }).label}:
              </span>{" "}
              {s.detail}
            </p>
          ))}
      </div>
    </div>
  );
}
