"use client";
import { createSupabaseBrowser } from "@/lib/supabase/client";

export default function LoginPage() {
  const supabase = createSupabaseBrowser();

  const signIn = (provider: "google" | "github") =>
    supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });

  return (
    <main className="min-h-screen flex items-center justify-center p-6">
      <div className="glass p-10 w-full max-w-md text-center">
        <div className="w-16 h-16 mx-auto rounded-full bg-gradient-to-tr from-accent to-yellow-400 mb-6 shadow-[0_0_60px_rgba(249,115,22,0.4)]" />
        <h1 className="text-3xl font-bold text-neutral-100">
          Micro<span className="text-accent">Manus</span>
        </h1>
        <p className="text-neutral-400 mt-2 mb-8">
          An autonomous deep-research agent with full cost observability.
        </p>
        <div className="space-y-3">
          <button onClick={() => signIn("google")} className="btn-ghost w-full flex items-center justify-center gap-3">
            <svg width="18" height="18" viewBox="0 0 24 24"><path fill="#EA4335" d="M12 5.04c1.7 0 3.22.59 4.42 1.73l3.29-3.29C17.71 1.6 15.05.5 12 .5 7.4.5 3.44 3.12 1.5 6.94l3.85 2.99C6.29 7.07 8.92 5.04 12 5.04z"/><path fill="#4285F4" d="M23.5 12.27c0-.85-.08-1.67-.22-2.46H12v4.65h6.46c-.28 1.5-1.12 2.77-2.39 3.62l3.73 2.9c2.18-2.02 3.7-5 3.7-8.71z"/><path fill="#FBBC05" d="M5.35 14.07a7.05 7.05 0 0 1 0-4.14L1.5 6.94a11.51 11.51 0 0 0 0 10.12l3.85-2.99z"/><path fill="#34A853" d="M12 23.5c3.05 0 5.61-1 7.48-2.72l-3.73-2.9c-1.03.7-2.36 1.1-3.75 1.1-3.08 0-5.71-2.03-6.65-4.91L1.5 17.06C3.44 20.88 7.4 23.5 12 23.5z"/></svg>
            Continue with Google
          </button>
          <button onClick={() => signIn("github")} className="btn-ghost w-full flex items-center justify-center gap-3">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M12 .5C5.65.5.5 5.65.5 12a11.5 11.5 0 0 0 7.86 10.91c.58.1.79-.25.79-.55v-2.15c-3.2.7-3.87-1.36-3.87-1.36-.52-1.33-1.28-1.68-1.28-1.68-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.23-1.28-5.23-5.68 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11.05 11.05 0 0 1 5.78 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.41-2.69 5.38-5.25 5.67.41.35.78 1.05.78 2.12v3.14c0 .3.2.66.8.55A11.5 11.5 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5z"/></svg>
            Continue with GitHub
          </button>
        </div>
        <p className="text-xs text-neutral-500 mt-8">
          New accounts start behind a paywall — unlock with a coupon or a $5 test payment.
        </p>
      </div>
    </main>
  );
}
