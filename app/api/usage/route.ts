import { NextResponse } from "next/server";
import { createSupabaseServer } from "@/lib/supabase/server";

// Per-thread cost & token stats for the usage dashboard.
export async function GET() {
  const supabase = createSupabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data: threads } = await supabase
    .from("threads")
    .select("id, title, created_at")
    .order("created_at", { ascending: false });

  const { data: msgs } = await supabase
    .from("messages")
    .select("thread_id, model, input_tokens, output_tokens, cache_read_tokens, cost_usd")
    .eq("role", "assistant");

  const byThread: Record<string, any> = {};
  for (const m of msgs || []) {
    const t = (byThread[m.thread_id] ||= {
      runs: 0, input_tokens: 0, output_tokens: 0, cache_read_tokens: 0,
      cost_usd: 0, models: new Set<string>(),
    });
    t.runs += 1;
    t.input_tokens += Number(m.input_tokens);
    t.output_tokens += Number(m.output_tokens);
    t.cache_read_tokens += Number(m.cache_read_tokens);
    t.cost_usd += Number(m.cost_usd);
    if (m.model) t.models.add(m.model);
  }

  const rows = (threads || []).map((t) => ({
    id: t.id,
    title: t.title,
    created_at: t.created_at,
    runs: byThread[t.id]?.runs || 0,
    input_tokens: byThread[t.id]?.input_tokens || 0,
    output_tokens: byThread[t.id]?.output_tokens || 0,
    cache_read_tokens: byThread[t.id]?.cache_read_tokens || 0,
    cost_usd: byThread[t.id]?.cost_usd || 0,
    models: Array.from(byThread[t.id]?.models || []),
  }));

  return NextResponse.json({ threads: rows });
}
