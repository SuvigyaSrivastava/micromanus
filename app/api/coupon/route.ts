import { NextResponse } from "next/server";
import { createSupabaseServer, createSupabaseAdmin } from "@/lib/supabase/server";

const VALID_COUPON = "SID_DRDROID";
const CREDITS_GRANTED = 5;

export async function POST(request: Request) {
  const supabase = createSupabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const { code } = await request.json();
  if (typeof code !== "string" || code.trim().toUpperCase() !== VALID_COUPON) {
    return NextResponse.json({ error: "Invalid coupon code." }, { status: 400 });
  }

  const admin = createSupabaseAdmin();
  const { data: profile } = await admin
    .from("profiles")
    .select("unlocked")
    .eq("id", user.id)
    .single();

  if (profile?.unlocked) {
    return NextResponse.json({ ok: true, already: true });
  }

  const { error } = await admin
    .from("profiles")
    .update({ unlocked: true, unlock_method: "coupon", credits: CREDITS_GRANTED })
    .eq("id", user.id);

  if (error) return NextResponse.json({ error: "Something went wrong." }, { status: 500 });
  return NextResponse.json({ ok: true });
}
