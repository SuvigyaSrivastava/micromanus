"use client";
import { useEffect, useState } from "react";
import { MODELS, PROVIDER_LABELS } from "@/lib/models";

export default function SettingsPage() {
  const [apiKey, setApiKey] = useState("");
  const [modelId, setModelId] = useState(MODELS[0].id);
  const [baseUrl, setBaseUrl] = useState("");
  const [savedProviders, setSavedProviders] = useState<string[]>([]);
  const [savedKeys, setSavedKeys] = useState<any[]>([]);
  const [activeModel, setActiveModel] = useState<string | null>(null);
  const [status, setStatus] = useState<"idle" | "saving" | "ok" | "error">("idle");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    fetch("/api/keys").then((r) => r.json()).then((d) => {
      setSavedProviders(d.providers || []);
      setSavedKeys(d.keys || []);
      setActiveModel(d.active_model);
      if (d.active_model) setModelId(d.active_model);
    });
  }, []);

  const selectedModel = MODELS.find((m) => m.id === modelId)!;
  const providerHasKey = savedProviders.includes(selectedModel.provider);
  const isActive = activeModel === modelId;

  async function submit(withKey: boolean) {
    setStatus("saving");
    setError("");
    setMessage("");
    const res = await fetch("/api/keys", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        apiKey: withKey ? apiKey : undefined,
        model: modelId,
        baseUrl: baseUrl || undefined,
      }),
    });
    const d = await res.json();
    if (res.ok) {
      setStatus("ok");
      setActiveModel(modelId);
      if (withKey && !savedProviders.includes(selectedModel.provider)) {
        setSavedProviders([...savedProviders, selectedModel.provider]);
      }
      setMessage(
        withKey
          ? "✓ Key validated and saved. This model is now active."
          : "✓ Switched — using your saved key for this provider."
      );
      setApiKey("");
    } else {
      setStatus("error");
      setError(d.error);
    }
  }

  return (
    <div className="h-full overflow-y-auto p-4 sm:p-8">
      <div className="max-w-2xl mx-auto">
        <h1 className="text-2xl font-bold text-neutral-100 mb-1">API Key & Model</h1>
        <p className="text-neutral-500 text-sm mb-8">
          Bring your own keys — one per provider, validated with a real call,
          encrypted at rest. Swap models freely; saved keys are reused automatically.
        </p>

        <div className="glass p-6 space-y-5">
          <div>
            <label className="text-sm text-neutral-300 block mb-2">Model</label>
            <div className="grid sm:grid-cols-2 gap-2">
              {MODELS.map((m) => {
                const hasKey = savedProviders.includes(m.provider);
                return (
                  <button
                    key={m.id}
                    onClick={() => { setModelId(m.id); setMessage(""); setError(""); }}
                    className={`text-left p-3 rounded-lg border transition-colors relative ${
                      modelId === m.id
                        ? "border-accent bg-accent/10"
                        : "border-surface-border hover:border-neutral-600"
                    }`}
                  >
                    <p className="text-sm font-medium text-neutral-200">
                      {m.label}
                      {activeModel === m.id && (
                        <span className="ml-2 text-[10px] text-emerald-400">● ACTIVE</span>
                      )}
                    </p>
                    <p className="text-xs text-neutral-500">
                      {PROVIDER_LABELS[m.provider]}
                      {hasKey && <span className="text-emerald-500"> · key saved</span>}
                    </p>
                    <p className="text-[11px] text-neutral-600 mt-1">
                      ${m.pricing.input}/M in · ${m.pricing.output}/M out · $
                      {m.pricing.cacheRead}/M cached
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {providerHasKey && !isActive && (
            <button
              onClick={() => submit(false)}
              disabled={status === "saving"}
              className="btn-accent w-full"
            >
              {status === "saving"
                ? "Switching…"
                : `Use ${selectedModel.label} with saved ${PROVIDER_LABELS[selectedModel.provider]} key`}
            </button>
          )}

          <div>
            <label className="text-sm text-neutral-300 block mb-2">
              {PROVIDER_LABELS[selectedModel.provider]} API key
              {providerHasKey && (
                <span className="text-neutral-600"> — saved; enter a new one to replace</span>
              )}
            </label>
            <input
              type="password"
              className="input-dark"
              placeholder={providerHasKey ? "Replace saved key (optional)" : "Paste your key…"}
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
            />
          </div>

          <div>
            <label className="text-sm text-neutral-300 block mb-2">
              Custom OpenAI-compatible endpoint{" "}
              <span className="text-neutral-600">(optional)</span>
            </label>
            <input
              className="input-dark"
              placeholder="https://your-endpoint/v1 — leave empty for the provider default"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
            />
          </div>

          <button
            onClick={() => submit(true)}
            disabled={!apiKey || status === "saving"}
            className="btn-accent w-full"
          >
            {status === "saving" ? "Validating key with a live call…" : "Validate & Save"}
          </button>

          {status === "ok" && <p className="text-emerald-400 text-sm">{message}</p>}
          {status === "error" && <p className="text-red-400 text-sm">{error}</p>}
        </div>

        {savedKeys.length > 0 && (
          <div className="glass p-5 mt-6">
            <h2 className="text-sm font-semibold text-neutral-200 mb-1">Saved API keys</h2>
            <p className="text-xs text-neutral-600 mb-3">
              Keys are AES-256 encrypted at rest and only decrypted server-side at
              call time — they can never be revealed, only replaced or deleted.
            </p>
            <div className="space-y-2">
              {savedKeys.map((k) => {
                const p = k.provider as keyof typeof PROVIDER_LABELS;
                const modelLabel = MODELS.find((m) => m.id === k.model)?.label || k.model;
                return (
                  <div
                    key={k.provider}
                    className="flex items-center justify-between px-3 py-2.5 rounded-lg border border-surface-border text-sm gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-neutral-200">
                        {PROVIDER_LABELS[p] || k.provider}
                        <span className="text-neutral-500 ml-2 font-mono text-xs">
                          ••••{k.key_last4 || "????"}
                        </span>
                      </p>
                      <p className="text-[11px] text-neutral-600 truncate">
                        {modelLabel}
                        {k.base_url ? ` · custom endpoint` : ""} · validated{" "}
                        {new Date(k.updated_at).toLocaleDateString()}
                      </p>
                    </div>
                    <button
                      onClick={async () => {
                        if (!window.confirm(`Delete your ${PROVIDER_LABELS[p] || k.provider} key? Models using it will be deactivated.`)) return;
                        await fetch("/api/keys", {
                          method: "DELETE",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ provider: k.provider }),
                        });
                        setSavedKeys(savedKeys.filter((x) => x.provider !== k.provider));
                        setSavedProviders(savedProviders.filter((x) => x !== k.provider));
                        const activeM = MODELS.find((m) => m.id === activeModel);
                        if (activeM?.provider === k.provider) setActiveModel(null);
                      }}
                      className="text-xs text-neutral-500 hover:text-red-400 shrink-0"
                    >
                      Delete
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <p className="text-xs text-neutral-600 mt-4 leading-relaxed">
          Costs are computed from the selected model's published pricing, split by
          input / output / cached tokens. Prompt caching is automatic — cache hits
          show up in traces and cost less.
        </p>
      </div>
    </div>
  );
}
