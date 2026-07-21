import { NextResponse } from "next/server";
import { createSupabaseServer } from "@/lib/supabase/server";

export async function GET() {
  const supabase = createSupabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data } = await supabase
    .from("threads")
    .select("id, title, created_at")
    .order("created_at", { ascending: false })
    .limit(100);

  return NextResponse.json({ threads: data || [] });
}
