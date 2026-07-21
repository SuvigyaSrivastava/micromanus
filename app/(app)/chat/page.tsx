"use client";
import { useEffect, useRef, useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { marked } from "marked";
import TraceView from "@/components/TraceView";
import MeterPanel from "@/components/MeterPanel";
import { MODELS, PROVIDER_LABELS } from "@/lib/models";

const SAMPLE_PROMPTS = [
  {
    title: "Deep research + PDF",
    prompt:
      "Create a report explaining the recent forest fires in California, what is causing them and what can be done to avoid them.",
  },
  {
    title: "Market scan",
    prompt: "Research the current state of AI coding agents and compare the top 3 products.",
  },
  {
    title: "Quick brief",
    prompt: "What happened in tech news this week? Give me a sourced brief.",
  },
];

function ChatInner() {
  const router = useRouter();
  const params = useSearchParams();
  const threadParam = params.get("thread");

  const [messages, setMessages] = useState<any[]>([]);
  const [input, setInput] = useState("");
  const [running, setRunning] = useState(false);
  const [liveSteps, setLiveSteps] = useState<any[]>([]);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [credits, setCredits] = useState(0);
  const [modelId, setModelId] = useState<string | null>(null);
  const [hasKey, setHasKey] = useState(true);
  const [providers, setProviders] = useState<string[]>([]);
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const [switching, setSwitching] = useState(false);
  const threadIdRef = useRef<string | null>(threadParam);
  const bottomRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    fetch("/api/profile").then((r) => r.json()).then((d) => setCredits(d.credits));
    fetch("/api/keys").then((r) => r.json()).then((d) => {
      setModelId(d.active_model || null);
      setHasKey(!!d.active_model);
      setProviders(d.providers || []);
    });
  }, []);

  useEffect(() => {
    threadIdRef.current = threadParam;
    if (threadParam) {
      fetch(`/api/threads/${threadParam}`)
        .then((r) => r.json())
        .then((d) => setMessages(d.messages || []));
    } else {
      setMessages([]);
    }
    setError("");
    setLiveSteps([]);
  }, [threadParam]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "auto" });
  }, [messages, liveSteps, status]);

  const threadCost = messages.reduce((a, m) => a + Number(m.cost_usd || 0), 0);
  const lastAssistant = [...messages].reverse().find((m) => m.role === "assistant");
  const contextTokens = lastAssistant
    ? Number(lastAssistant.input_tokens) + Number(lastAssistant.output_tokens)
    : 0;

  async function send(promptOverride?: string) {
    const prompt = (promptOverride ?? input).trim();
    if (!prompt || running) return;
    setInput("");
    setError("");
    setRunning(true);
    setLiveSteps([]);
    setStatus("Starting research…");
    setMessages((m) => [...m, { role: "user", content: prompt, id: `u-${Date.now()}` }]);

    const ac = new AbortController();
    abortRef.current = ac;
    try {
      const res = await fetch("/api/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ threadId: threadIdRef.current, prompt }),
        signal: ac.signal,
      });

      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || `Request failed (${res.status})`);
      }

      const reader = res.body!.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split("\n\n");
        buffer = parts.pop() || "";
        for (const part of parts) {
          if (!part.startsWith("data: ")) continue;
          const evt = JSON.parse(part.slice(6));
          if (evt.type === "thread") {
            if (!threadIdRef.current) {
              threadIdRef.current = evt.id;
              window.history.replaceState(null, "", `/chat?thread=${evt.id}`);
            }
          } else if (evt.type === "status") {
            setStatus(evt.text);
          } else if (evt.type === "step") {
            setLiveSteps((s) => [...s, evt.step]);
          } else if (evt.type === "final") {
            setMessages((m) => [
              ...m,
              {
                id: `a-${Date.now()}`,
                role: "assistant",
                content: evt.content,
                pdf_url: evt.pdfUrl,
                steps: null, // set below via liveSteps closure workaround
                input_tokens: evt.usage.input_tokens,
                output_tokens: evt.usage.output_tokens,
                cache_read_tokens: evt.usage.cache_read_tokens,
                cost_usd: evt.usage.cost_usd,
                _liveSteps: true,
              },
            ]);
            setCredits(evt.credits);
          } else if (evt.type === "error") {
            setError(evt.error);
          }
        }
      }
    } catch (e: any) {
      if (e.name === "AbortError") {
        setError("Run stopped. Note: the research may still complete server-side — refresh to see it.");
      } else {
        setError(e.message || "Something went wrong.");
      }
    } finally {
      setRunning(false);
      setStatus("");
      abortRef.current = null;
    }
  }

  function exportChatMarkdown() {
    const md = messages
      .map((m) =>
        m.role === "user" ? `## You\n\n${m.content}` : `## MicroManus\n\n${m.content}`
      )
      .join("\n\n---\n\n");
    const blob = new Blob([`# MicroManus Chat Export\n\n${md}`], {
      type: "text/markdown",
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "micromanus-chat.md";
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const lastUserPrompt = [...messages].reverse().find((m) => m.role === "user")?.content;

  async function switchModel(id: string) {
    setSwitching(true);
    const res = await fetch("/api/keys", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: id }),
    });
    setSwitching(false);
    setModelMenuOpen(false);
    if (res.ok) {
      setModelId(id);
      setHasKey(true);
    }
  }

  const activeModel = MODELS.find((m) => m.id === modelId);

  return (
    <div className="flex h-full">
      <div className="flex-1 flex flex-col min-w-0">
        {/* Header: model switcher */}
        <div className="border-b border-surface-border px-4 py-2 flex items-center justify-between relative">
          <button
            onClick={() => setModelMenuOpen(!modelMenuOpen)}
            className="flex items-center gap-2 text-sm text-neutral-300 hover:text-neutral-100 px-2 py-1 rounded-lg hover:bg-white/5"
          >
            <span className="w-2 h-2 rounded-full bg-accent" />
            {switching ? "Switching…" : activeModel?.label || "Select model"}
            <span className="text-neutral-600 text-xs">▾</span>
          </button>
          {modelMenuOpen && (
            <div className="absolute top-full left-2 mt-1 z-20 glass p-1.5 w-72 shadow-xl">
              {MODELS.map((m) => {
                const enabled = providers.includes(m.provider);
                return (
                  <button
                    key={m.id}
                    disabled={!enabled || running}
                    onClick={() => switchModel(m.id)}
                    title={
                      enabled
                        ? `Switch to ${m.label}`
                        : "Configure this provider's API key in Settings to activate"
                    }
                    className={`w-full text-left px-3 py-2 rounded-lg text-sm flex items-center justify-between ${
                      m.id === modelId
                        ? "bg-accent/15 text-accent"
                        : enabled
                        ? "text-neutral-300 hover:bg-white/5"
                        : "text-neutral-600 cursor-not-allowed"
                    }`}
                  >
                    <span>
                      {m.label}
                      <span className="block text-[11px] text-neutral-600">
                        {PROVIDER_LABELS[m.provider]}
                      </span>
                    </span>
                    {!enabled && (
                      <a
                        href="/settings"
                        className="text-[11px] text-accent hover:underline pointer-events-auto"
                        onClick={(e) => e.stopPropagation()}
                      >
                        add key
                      </a>
                    )}
                    {m.id === modelId && enabled && <span className="text-xs">✓</span>}
                  </button>
                );
              })}
            </div>
          )}
          <span className="text-xs text-neutral-600 hidden sm:block">
            {credits} credits left
          </span>
        </div>
        <div
          className="flex-1 overflow-y-auto px-4 sm:px-6 py-6"
          onClick={() => modelMenuOpen && setModelMenuOpen(false)}
        >
          {messages.length === 0 && !running && (
            <div className="max-w-2xl mx-auto text-center mt-24">
              <div className="w-14 h-14 mx-auto rounded-full bg-gradient-to-tr from-accent to-yellow-400 mb-5 shadow-[0_0_60px_rgba(249,115,22,0.35)]" />
              <h1 className="text-3xl font-bold text-neutral-100">
                What should I <span className="text-accent">research</span>?
              </h1>
              <p className="text-neutral-500 mt-2 mb-8 text-sm">
                I search the web, read sources, and can generate PDF reports —
                every run fully traced with cost breakdown.
              </p>
              {!hasKey && (
                <p className="text-amber-400 text-sm mb-6">
                  First, add your API key in{" "}
                  <a href="/settings" className="underline">Settings</a>.
                </p>
              )}
              <div className="grid sm:grid-cols-3 gap-3 text-left">
                {SAMPLE_PROMPTS.map((s) => (
                  <button
                    key={s.title}
                    onClick={() => send(s.prompt)}
                    disabled={!hasKey || running}
                    className="glass p-4 hover:border-accent/50 transition-colors text-left disabled:opacity-50"
                  >
                    <p className="text-sm font-medium text-neutral-200">{s.title}</p>
                    <p className="text-xs text-neutral-500 mt-1 line-clamp-2">{s.prompt}</p>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="max-w-3xl mx-auto space-y-6">
            {messages.map((m, idx) => (
              <div key={m.id || idx} id={`msg-${idx}`}>
                <MessageBubble
                  message={m}
                  liveSteps={m._liveSteps ? liveSteps : m.steps}
                  isLast={idx === messages.length - 1 && !running}
                  onAsk={(q: string) => send(q)}
                />
              </div>
            ))}

            {!running && messages.length > 0 && lastUserPrompt && (
              <div className="flex gap-3 text-xs text-neutral-500">
                <button onClick={() => send(lastUserPrompt)} className="hover:text-accent">
                  ↻ Regenerate
                </button>
                <button onClick={exportChatMarkdown} className="hover:text-accent">
                  ⇩ Export chat (.md)
                </button>
              </div>
            )}

            {running && (
              <div className="glass p-4">
                <div className="flex items-center gap-3 text-sm text-neutral-300">
                  <div className="w-4 h-4 rounded-full border-2 border-accent border-t-transparent animate-spin" />
                  {status || "Working…"}
                </div>
                {liveSteps.length > 0 && (
                  <div className="mt-3 space-y-1">
                    {liveSteps.map((s, i) => (
                      <p key={i} className="text-xs text-neutral-500">
                        {s.kind === "llm" ? "🧠 Reasoning" :
                         s.kind === "web_search" ? `🔍 Searched: ${s.detail}` :
                         s.kind === "fetch_page" ? `📄 Read: ${s.detail}` :
                         s.kind === "generate_pdf" ? `📑 PDF: ${s.detail}` : s.kind}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            )}

            {error && (
              <div className="border border-red-900 bg-red-950/40 rounded-xl p-4 text-sm text-red-300">
                {error}
              </div>
            )}
            <div ref={bottomRef} />
          </div>
        </div>

        <div className="border-t border-surface-border p-4">
          <div className="max-w-3xl mx-auto flex gap-2">
            <textarea
              className="input-dark resize-none"
              rows={2}
              placeholder={hasKey ? "Ask me to research anything…" : "Add your API key in Settings first"}
              value={input}
              disabled={!hasKey || running}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  send();
                }
              }}
            />
            {running ? (
              <button
                onClick={() => abortRef.current?.abort()}
                className="btn-ghost self-end border-red-900 text-red-400 hover:border-red-500"
              >
                ■ Stop
              </button>
            ) : (
              <button
                onClick={() => send()}
                disabled={!hasKey || !input.trim()}
                className="btn-accent self-end"
              >
                Send
              </button>
            )}
          </div>
          {credits < 1 && (
            <p className="max-w-3xl mx-auto text-xs text-amber-400 mt-2">
              You're out of credits.
            </p>
          )}
        </div>
      </div>

      {/* Jump stripes: hover shows the prompt list (ChatGPT-style), click scrolls */}
      {messages.length > 2 && (
        <div className="hidden sm:flex flex-col gap-1.5 justify-center px-1.5 shrink-0 relative group/stripes">
          {messages.map((m, idx) =>
            m.role === "user" ? (
              <button
                key={idx}
                onClick={() =>
                  document
                    .getElementById(`msg-${idx}`)
                    ?.scrollIntoView({ behavior: "smooth", block: "start" })
                }
                className="w-4 h-1 rounded-full bg-neutral-700 hover:bg-accent transition-colors"
              />
            ) : null
          )}
          <div className="hidden group-hover/stripes:block absolute right-full top-1/2 -translate-y-1/2 mr-1 w-72 max-h-96 overflow-y-auto glass p-1.5 z-30 shadow-2xl">
            {messages.map((m, idx) =>
              m.role === "user" ? (
                <button
                  key={idx}
                  onClick={() =>
                    document
                      .getElementById(`msg-${idx}`)
                      ?.scrollIntoView({ behavior: "smooth", block: "start" })
                  }
                  className="w-full text-left px-3 py-2 rounded-lg text-sm text-neutral-300 hover:bg-white/10 truncate"
                >
                  {String(m.content).slice(0, 80)}
                </button>
              ) : null
            )}
          </div>
        </div>
      )}

      <MeterPanel
        credits={credits}
        modelId={modelId}
        contextTokens={contextTokens}
        threadCost={threadCost}
      />
    </div>
  );
}

function MessageBubble({
  message,
  liveSteps,
  isLast,
  onAsk,
}: {
  message: any;
  liveSteps: any[];
  isLast?: boolean;
  onAsk?: (q: string) => void;
}) {
  const [showTrace, setShowTrace] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportedUrl, setExportedUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const steps = liveSteps || message.steps;

  if (message.role === "user") {
    return (
      <div className="flex justify-end">
        <div className="bg-accent/15 border border-accent/25 rounded-2xl rounded-br-sm px-4 py-2.5 max-w-[80%] text-neutral-100 text-sm whitespace-pre-wrap">
          {message.content}
        </div>
      </div>
    );
  }

  // Split out the FOLLOWUPS trailer
  const raw = message.content || "";
  const fuMatch = raw.match(/\n?FOLLOWUPS:\s*(.+)\s*$/);
  const body = fuMatch ? raw.slice(0, fuMatch.index) : raw;
  const followups: string[] = fuMatch
    ? fuMatch[1].split("|").map((s: string) => s.trim()).filter(Boolean).slice(0, 3)
    : [];

  async function exportPdf() {
    setExporting(true);
    const res = await fetch("/api/export-pdf", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "MicroManus Research Report", markdown: body }),
    });
    const d = await res.json();
    setExporting(false);
    if (d.url) {
      setExportedUrl(d.url);
      window.open(d.url, "_blank");
    }
  }

  return (
    <div className="glass p-5">
      <div
        className="prose-report text-sm text-neutral-300"
        dangerouslySetInnerHTML={{ __html: marked.parse(body) as string }}
      />
      {message.pdf_url && (
        <a
          href={message.pdf_url}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-2 mt-3 px-3 py-2 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-sm hover:bg-emerald-500/20"
        >
          📑 Download PDF report
        </a>
      )}
      <div className="flex items-center gap-4 mt-3 pt-3 border-t border-surface-border text-xs text-neutral-500">
        {Number(message.cost_usd) > 0 && (
          <span>
            ${Number(message.cost_usd).toFixed(4)} ·{" "}
            {Number(message.input_tokens).toLocaleString()} in /{" "}
            {Number(message.output_tokens).toLocaleString()} out
            {Number(message.cache_read_tokens) > 0 &&
              ` · ${Number(message.cache_read_tokens).toLocaleString()} cached`}
          </span>
        )}
        {steps?.length > 0 && (
          <button
            onClick={() => setShowTrace(!showTrace)}
            className="text-accent hover:underline"
          >
            {showTrace ? "Hide trace" : "View trace ▸"}
          </button>
        )}
        <button
          onClick={() => {
            navigator.clipboard.writeText(body);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
          className="hover:text-neutral-300"
        >
          {copied ? "✓ Copied" : "Copy"}
        </button>
        {!message.pdf_url &&
          (exportedUrl ? (
            <a href={exportedUrl} target="_blank" rel="noreferrer" className="text-emerald-400 hover:underline">
              Open PDF
            </a>
          ) : (
            <button onClick={exportPdf} disabled={exporting} className="hover:text-neutral-300">
              {exporting ? "Exporting…" : "Export as PDF"}
            </button>
          ))}
      </div>
      {showTrace && <TraceView steps={steps} />}
      {isLast && followups.length > 0 && onAsk && (
        <div className="flex flex-wrap gap-2 mt-3">
          {followups.map((q) => (
            <button
              key={q}
              onClick={() => onAsk(q)}
              className="text-xs px-3 py-1.5 rounded-full border border-surface-border text-neutral-400 hover:border-accent/60 hover:text-accent transition-colors"
            >
              {q}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function ChatPage() {
  return (
    <Suspense>
      <ChatInner />
    </Suspense>
  );
}
