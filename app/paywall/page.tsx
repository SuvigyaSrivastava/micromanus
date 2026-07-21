"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

export default function PaywallPage() {
  const [coupon, setCoupon] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState<"coupon" | "stripe" | null>(null);
  const router = useRouter();

  async function redeemCoupon() {
    setError("");
    setLoading("coupon");
    const res = await fetch("/api/coupon", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: coupon.trim() }),
    });
    setLoading(null);
    if (res.ok) router.push("/chat");
    else setError((await res.json()).error || "Invalid coupon code.");
  }

  async function payWithCard() {
    setError("");
    setLoading("stripe");
    const res = await fetch("/api/stripe/checkout", { method: "POST" });
    const data = await res.json();
    if (data.url) window.location.href = data.url;
    else {
      setLoading(null);
      setError(data.error || "Could not start checkout.");
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center p-6">
      <div className="glass p-10 w-full max-w-lg">
        <h1 className="text-2xl font-bold text-neutral-100">
          Unlock Micro<span className="text-accent">Manus</span>
        </h1>
        <p className="text-neutral-400 mt-2 mb-8">
          Get <span className="text-accent font-semibold">5 research credits</span>{" "}
          — each credit runs one full deep-research session.
        </p>

        <div className="space-y-6">
          <div className="border border-surface-border rounded-xl p-5">
            <h2 className="font-semibold text-neutral-200 mb-1">Pay $5 with card</h2>
            <p className="text-sm text-neutral-500 mb-3">
              Stripe test mode — use card{" "}
              <code className="text-accent">4242 4242 4242 4242</code>, any future
              expiry, any CVC.
            </p>
            <button onClick={payWithCard} disabled={loading !== null} className="btn-accent w-full">
              {loading === "stripe" ? "Redirecting to Stripe…" : "Pay $5 · Get 5 credits"}
            </button>
          </div>

          <div className="flex items-center gap-3 text-neutral-600 text-sm">
            <div className="h-px bg-surface-border flex-1" /> or <div className="h-px bg-surface-border flex-1" />
          </div>

          <div className="border border-surface-border rounded-xl p-5">
            <h2 className="font-semibold text-neutral-200 mb-3">Have a coupon?</h2>
            <div className="flex gap-2">
              <input
                className="input-dark"
                placeholder="Have a code? e.g. SID_DRDROID"
                value={coupon}
                onChange={(e) => setCoupon(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && redeemCoupon()}
              />
              <button onClick={redeemCoupon} disabled={loading !== null || !coupon.trim()} className="btn-ghost whitespace-nowrap">
                {loading === "coupon" ? "Checking…" : "Redeem"}
              </button>
            </div>
          </div>
        </div>

        {error && <p className="text-red-400 text-sm mt-4">{error}</p>}
      </div>
    </main>
  );
}
