"use client";
// Right-hand meters: credits left, context window usage, running thread cost.

import { MODELS } from "@/lib/models";

export default function MeterPanel({
  credits,
  modelId,
  contextTokens,
  threadCost,
}: {
  credits: number;
  modelId: string | null;
  contextTokens: number;
  threadCost: number;
}) {
  const model = MODELS.find((m) => m.id === modelId);
  const ctxMax = model?.contextWindow || 128000;
  const ctxPct = Math.min((contextTokens / ctxMax) * 100, 100);

  return (
    <div className="w-60 shrink-0 border-l border-surface-border p-4 space-y-5 hidden lg:block overflow-y-auto">
      <div>
        <div className="flex justify-between text-xs mb-1.5">
          <span className="text-neutral-400">Credits</span>
          <span className="text-neutral-200 font-medium">{credits} / 5</span>
        </div>
        <div className="h-1.5 bg-white/5 rounded-full overflow-hidden">
          <div
            className="h-full bg-accent rounded-full transition-all"
            style={{ width: `${(credits / 5) * 100}%` }}
          />
        </div>
        <p className="text-[11px] text-neutral-600 mt-1">1 credit per research run</p>
      </div>

      <div>
        <div className="flex justify-between text-xs mb-1.5">
          <span className="text-neutral-400">Context window</span>
          <span className="text-neutral-200 font-medium">
            {contextTokens >= 1000
              ? `${(contextTokens / 1000).toFixed(1)}k`
              : contextTokens}{" "}
            / {(ctxMax / 1000).toFixed(0)}k
          </span>
        </div>
        <div className="h-1.5 bg-white/5 rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all ${
              ctxPct > 80 ? "bg-red-500" : "bg-sky-400"
            }`}
            style={{ width: `${ctxPct}%` }}
          />
        </div>
        <p className="text-[11px] text-neutral-600 mt-1">
          {model ? model.label : "No model configured"}
        </p>
      </div>

      <div>
        <div className="flex justify-between text-xs mb-1">
          <span className="text-neutral-400">This chat</span>
          <span className="text-accent font-semibold">${threadCost.toFixed(4)}</span>
        </div>
        <p className="text-[11px] text-neutral-600">
          Live LLM spend across this thread
        </p>
      </div>

      <div className="pt-3 border-t border-surface-border">
        <p className="text-[11px] leading-relaxed text-neutral-600">
          Every run is fully traced — expand{" "}
          <span className="text-neutral-400">View trace</span> under any answer to
          see per-call tokens, cache hits, latency and cost.
        </p>
      </div>
    </div>
  );
}
