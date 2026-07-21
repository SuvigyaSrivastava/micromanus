import { NextResponse } from "next/server";
import Stripe from "stripe";
import { createSupabaseServer, createSupabaseAdmin } from "@/lib/supabase/server";

// Fallback verification: if the webhook hasn't landed yet, check the
// checkout session directly and unlock. Idempotent.
export async function GET(request: Request) {
  const supabase = createSupabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const admin = createSupabaseAdmin();
  const { data: profile } = await admin
    .from("profiles")
    .select("unlocked")
    .eq("id", user.id)
    .single();
  if (profile?.unlocked) return NextResponse.json({ unlocked: true });

  const sessionId = new URL(request.url).searchParams.get("session_id");
  if (!sessionId) return NextResponse.json({ unlocked: false });

  try {
    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);
    const session = await stripe.checkout.sessions.retrieve(sessionId);
    if (
      session.payment_status === "paid" &&
      session.metadata?.user_id === user.id
    ) {
      await admin
        .from("profiles")
        .update({ unlocked: true, unlock_method: "stripe", credits: 5 })
        .eq("id", user.id);
      return NextResponse.json({ unlocked: true });
    }
  } catch {
    // fall through
  }
  return NextResponse.json({ unlocked: false });
}
