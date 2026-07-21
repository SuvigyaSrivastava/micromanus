"use client";
import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";

function SuccessInner() {
  const router = useRouter();
  const params = useSearchParams();
  const [status, setStatus] = useState("Confirming your payment…");

  useEffect(() => {
    const sessionId = params.get("session_id");
    let tries = 0;
    const interval = setInterval(async () => {
      tries++;
      // Verify server-side (covers the case where the webhook is delayed)
      const res = await fetch(`/api/stripe/verify?session_id=${sessionId}`);
      const data = await res.json();
      if (data.unlocked) {
        clearInterval(interval);
        setStatus("Payment confirmed! Redirecting…");
        setTimeout(() => router.push("/chat"), 800);
      } else if (tries > 15) {
        clearInterval(interval);
        setStatus("Taking longer than expected — refresh in a moment.");
      }
    }, 1500);
    return () => clearInterval(interval);
  }, [params, router]);

  return (
    <main className="min-h-screen flex items-center justify-center">
      <div className="glass p-10 text-center">
        <div className="w-12 h-12 mx-auto rounded-full border-2 border-accent border-t-transparent animate-spin mb-4" />
        <p className="text-neutral-300">{status}</p>
      </div>
    </main>
  );
}

export default function SuccessPage() {
  return (
    <Suspense>
      <SuccessInner />
    </Suspense>
  );
}
