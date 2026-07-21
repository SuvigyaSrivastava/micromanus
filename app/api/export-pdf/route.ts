import { NextResponse } from "next/server";
import { createSupabaseServer } from "@/lib/supabase/server";
import { generatePdfReport } from "@/lib/agent/pdf";

// Deterministic "export this answer as PDF" — no model involvement.
export async function POST(request: Request) {
  const supabase = createSupabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { title, markdown } = await request.json();
  if (!markdown?.trim())
    return NextResponse.json({ error: "Nothing to export." }, { status: 400 });

  try {
    const url = await generatePdfReport(
      (title || "MicroManus Research Report").slice(0, 120),
      markdown,
      user.id
    );
    return NextResponse.json({ url });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || "Export failed" }, { status: 500 });
  }
}
