import { NextResponse } from "next/server";
import { createSupabaseServer } from "@/lib/supabase/server";

export async function GET() {
  const supabase = createSupabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data: profile } = await supabase
    .from("profiles")
    .select("unlocked, credits, unlock_method")
    .eq("id", user.id)
    .single();

  return NextResponse.json({
    email: user.email,
    unlocked: profile?.unlocked ?? false,
    credits: profile?.credits ?? 0,
    unlock_method: profile?.unlock_method ?? null,
  });
}
