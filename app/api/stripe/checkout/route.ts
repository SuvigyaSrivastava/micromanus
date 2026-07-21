import { NextResponse } from "next/server";
import Stripe from "stripe";
import { createSupabaseServer } from "@/lib/supabase/server";

export async function POST() {
  const supabase = createSupabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  try {
    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);
    const appUrl = process.env.NEXT_PUBLIC_APP_URL!;

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      payment_method_types: ["card"],
      line_items: [
        {
          price_data: {
            currency: "usd",
            product_data: {
              name: "MicroManus — 5 Research Credits",
              description: "Unlock the deep research agent (5 credits)",
            },
            unit_amount: 500,
          },
          quantity: 1,
        },
      ],
      customer_email: user.email ?? undefined,
      metadata: { user_id: user.id },
      success_url: `${appUrl}/paywall/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${appUrl}/paywall`,
    });

    return NextResponse.json({ url: session.url });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || "Stripe error" }, { status: 500 });
  }
}
