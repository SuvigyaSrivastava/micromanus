import OpenAI from "openai";
import { createSupabaseServer, createSupabaseAdmin } from "@/lib/supabase/server";
import { decrypt } from "@/lib/crypto";
import { getModel, computeCostUsd, PROVIDER_BASE_URLS } from "@/lib/models";
import { TOOL_DEFINITIONS, webSearch, fetchPage } from "@/lib/agent/tools";
import { generatePdfReport } from "@/lib/agent/pdf";

export const maxDuration = 300; // allow long research runs where plan permits
export const dynamic = "force-dynamic";

const MAX_ITERATIONS = 6;

// Retry helper for provider rate limits (free tiers hit 429 easily).
async function withRetry<T>(fn: () => Promise<T>, tries = 3): Promise<T> {
  let lastErr: any;
  for (let i = 0; i < tries; i++) {
    try {
      return await fn();
    } catch (e: any) {
      lastErr = e;
      if (e?.status !== 429 || i === tries - 1) throw e;
      await new Promise((r) => setTimeout(r, 8000 * (i + 1)));
    }
  }
  throw lastErr;
}

const SYSTEM_PROMPT = `You are MicroManus, an autonomous deep-research agent.

Method:
1. Break the user's question into research angles.
2. Use web_search — IMPORTANT: issue MULTIPLE tool calls in PARALLEL in a single turn (e.g. 3 different search queries at once). Never do one search per turn.
3. Use fetch_page only for the 1-2 most promising sources (also in parallel with other calls when possible).
4. Aim to finish research within 2-3 turns total, then synthesize a well-structured answer in markdown, citing sources inline as [title](url).
5. MANDATORY: if the user's request contains words like "report", "document", or "PDF", you MUST call generate_pdf with the full report in markdown BEFORE giving your final answer — never skip it. Then summarize key findings in your reply and mention the PDF is attached. Also call it when a substantial research piece deserves a formal deliverable.

After your final answer, append one last line exactly in this format (three short follow-up questions the user might ask next):
FOLLOWUPS: question one | question two | question three

Rules:
- Ground every claim in what you found; never fabricate sources.
- Prefer recent sources for current-events questions.
- Be concise in your final reply; put depth in the PDF when one is generated.`;

function sseEncode(obj: any) {
  return new TextEncoder().encode(`data: ${JSON.stringify(obj)}\n\n`);
}

export async function POST(request: Request) {
  const supabase = createSupabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new Response("Unauthorized", { status: 401 });

  const admin = createSupabaseAdmin();

  // profile + credits gate
  const { data: profile } = await admin
    .from("profiles").select("unlocked, credits, active_model").eq("id", user.id).single();
  if (!profile?.unlocked)
    return Response.json({ error: "Account not unlocked." }, { status: 402 });
  if (profile.credits < 1)
    return Response.json({ error: "You're out of credits." }, { status: 402 });

  const model = getModel(profile.active_model || "");
  if (!model)
    return Response.json(
      { error: "No model selected. Pick one in Settings." },
      { status: 400 }
    );

  // key for the active model's provider
  const { data: keyRow } = await admin
    .from("api_keys")
    .select("*")
    .eq("user_id", user.id)
    .eq("provider", model.provider)
    .single();
  if (!keyRow)
    return Response.json(
      { error: "No API key configured for this model's provider. Add one in Settings." },
      { status: 400 }
    );

  const { threadId: incomingThreadId, prompt } = await request.json();
  if (!prompt?.trim())
    return Response.json({ error: "Empty prompt." }, { status: 400 });

  // thread
  let threadId = incomingThreadId as string | null;
  if (!threadId) {
    const { data: t, error } = await admin
      .from("threads")
      .insert({ user_id: user.id, title: prompt.slice(0, 80) })
      .select("id").single();
    if (error) return Response.json({ error: "Could not create thread." }, { status: 500 });
    threadId = t.id;
  }

  // history for context
  const { data: history } = await admin
    .from("messages")
    .select("role, content")
    .eq("thread_id", threadId)
    .order("created_at", { ascending: false })
    .limit(12)
    .then((r) => ({ data: (r.data || []).reverse() }));

  const apiKey = decrypt(keyRow.encrypted_key);
  const baseURL = keyRow.base_url || PROVIDER_BASE_URLS[model.provider];
  const client = new OpenAI({ apiKey, baseURL });

  const stream = new ReadableStream({
    async start(controller) {
      const send = (obj: any) => {
        try { controller.enqueue(sseEncode(obj)); } catch { /* client gone */ }
      };
      send({ type: "thread", id: threadId });

      const runStart = Date.now();
      let totalIn = 0, totalOut = 0, totalCache = 0, totalCost = 0;
      let pdfUrl: string | null = null;
      const steps: any[] = [];
      const events: any[] = []; // rows for usage_events

      const messages: any[] = [
        { role: "system", content: SYSTEM_PROMPT },
        ...(history || []).map((m) => ({ role: m.role, content: m.content })),
        { role: "user", content: prompt },
      ];

      let finalContent = "";

      try {
        // Soft limit at MAX_ITERATIONS (ask model to wrap up, tools stay
        // available — some providers 400 if the model emits a tool call
        // while tools are stripped), hard cap 2 iterations later.
        const HARD_CAP = MAX_ITERATIONS + 2;
        let wrapUpSent = false;
        for (let i = 0; i < HARD_CAP; i++) {
          const llmStart = Date.now();
          send({ type: "status", text: i === 0 ? "Thinking…" : "Analyzing results…" });

          if (i >= MAX_ITERATIONS - 1 && !wrapUpSent) {
            wrapUpSent = true;
            messages.push({
              role: "user",
              content:
                "Stop researching now. Do not call any more tools. Write your final answer using everything gathered so far, with source citations.",
            });
          }

          const completion = await withRetry(() =>
            client.chat.completions.create({
              model: model.id,
              messages,
              tools: TOOL_DEFINITIONS,
              temperature: 0.3,
              // Disable/minimize hidden "thinking" on Gemini for speed
              ...(model.provider === "google"
                ? ({ reasoning_effort: "low" } as any)
                : {}),
            })
          );

          const usage: any = completion.usage || {};
          const inTok = usage.prompt_tokens || 0;
          const outTok = usage.completion_tokens || 0;
          const cacheTok =
            usage.prompt_tokens_details?.cached_tokens ??
            usage.cached_tokens ?? 0;
          const cost = computeCostUsd(model.id, inTok, outTok, cacheTok);
          totalIn += inTok; totalOut += outTok; totalCache += cacheTok; totalCost += cost;

          const llmStep = {
            kind: "llm", detail: `LLM call #${i + 1}`, model: model.id,
            input_tokens: inTok, output_tokens: outTok, cache_read_tokens: cacheTok,
            cost_usd: cost, started_at: llmStart, ended_at: Date.now(),
          };
          steps.push(llmStep);
          events.push(llmStep);
          send({ type: "step", step: llmStep });

          const msg = completion.choices[0].message;
          messages.push(msg);

          if (!msg.tool_calls?.length) {
            finalContent = msg.content || "";
            break;
          }

          for (const tc of msg.tool_calls) {
            const args = JSON.parse(tc.function.arguments || "{}");
            const toolStart = Date.now();
            let result = "";
            let detail = "";

            if (tc.function.name === "web_search") {
              detail = args.query;
              send({ type: "status", text: `Searching: ${args.query}` });
              result = await webSearch(args.query);
            } else if (tc.function.name === "fetch_page") {
              detail = args.url;
              send({ type: "status", text: `Reading: ${args.url}` });
              result = await fetchPage(args.url);
            } else if (tc.function.name === "generate_pdf") {
              detail = args.title;
              send({ type: "status", text: `Generating PDF: ${args.title}` });
              try {
                pdfUrl = await generatePdfReport(args.title, args.markdown, user.id);
                result = `PDF generated successfully. Public URL: ${pdfUrl}`;
              } catch (e: any) {
                result = `PDF generation failed: ${e.message}`;
              }
            } else {
              result = "Unknown tool.";
            }

            const toolStep = {
              kind: tc.function.name, detail,
              input_tokens: 0, output_tokens: 0, cache_read_tokens: 0, cost_usd: 0,
              started_at: toolStart, ended_at: Date.now(),
            };
            steps.push(toolStep);
            events.push(toolStep);
            send({ type: "step", step: toolStep });

            messages.push({
              role: "tool",
              tool_call_id: tc.id,
              content: result,
            });
          }
        }

        if (!finalContent) {
          finalContent =
            "I reached the maximum number of research steps. Here is what I found so far — ask me to continue for more depth.";
        }

        // persist: user message, assistant message, usage events, deduct credit
        await admin.from("messages").insert({
          thread_id: threadId, user_id: user.id, role: "user", content: prompt,
        });
        const { data: assistantMsg } = await admin
          .from("messages")
          .insert({
            thread_id: threadId, user_id: user.id, role: "assistant",
            content: finalContent, steps, model: model.id,
            input_tokens: totalIn, output_tokens: totalOut,
            cache_read_tokens: totalCache, cost_usd: totalCost, pdf_url: pdfUrl,
          })
          .select("id").single();

        if (events.length) {
          await admin.from("usage_events").insert(
            events.map((e) => ({
              user_id: user.id, thread_id: threadId,
              message_id: assistantMsg?.id ?? null,
              kind: e.kind, detail: e.detail, model: e.model ?? null,
              input_tokens: e.input_tokens, output_tokens: e.output_tokens,
              cache_read_tokens: e.cache_read_tokens, cost_usd: e.cost_usd,
              started_at: new Date(e.started_at).toISOString(),
              ended_at: new Date(e.ended_at).toISOString(),
            }))
          );
        }

        const newCredits = profile.credits - 1;
        await admin.from("profiles").update({ credits: newCredits }).eq("id", user.id);

        send({
          type: "final",
          content: finalContent,
          pdfUrl,
          usage: {
            input_tokens: totalIn, output_tokens: totalOut,
            cache_read_tokens: totalCache, cost_usd: totalCost,
            duration_ms: Date.now() - runStart,
          },
          credits: newCredits,
        });
      } catch (e: any) {
        const msg =
          e?.status === 401
            ? "Your API key was rejected by the provider. Check it in Settings."
            : e?.status === 429
            ? "The model provider is rate-limiting your key (free tiers allow only a few requests/minute). Wait ~60s and try again."
            : e?.message || "Agent run failed.";
        send({ type: "error", error: msg });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
