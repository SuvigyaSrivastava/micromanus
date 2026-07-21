"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { createSupabaseBrowser } from "@/lib/supabase/client";

function ProfileFooter({
  email,
  onSignOut,
}: {
  email: string;
  onSignOut: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [profile, setProfile] = useState<any>(null);

  useEffect(() => {
    if (open && !profile) {
      fetch("/api/profile").then((r) => r.json()).then(setProfile);
    }
  }, [open, profile]);

  return (
    <div className="p-3 border-t border-surface-border relative">
      {open && (
        <div className="absolute bottom-full left-3 right-3 mb-2 glass p-4 text-sm z-30 shadow-xl">
          <p className="text-neutral-200 font-medium truncate">{email}</p>
          {profile ? (
            <div className="mt-2 space-y-1 text-xs text-neutral-400">
              <p>
                Credits: <span className="text-accent font-semibold">{profile.credits} / 5</span>
              </p>
              <p>
                Unlocked via:{" "}
                <span className="text-neutral-200">
                  {profile.unlock_method === "stripe" ? "Card payment ($5)" : "Coupon"}
                </span>
              </p>
            </div>
          ) : (
            <p className="mt-2 text-xs text-neutral-600">Loading…</p>
          )}
          <button
            onClick={onSignOut}
            className="mt-3 w-full btn-ghost text-xs py-1.5 text-center"
          >
            Sign out
          </button>
        </div>
      )}
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-white/5 text-left"
      >
        <span className="w-7 h-7 shrink-0 rounded-full bg-gradient-to-tr from-accent to-yellow-400 flex items-center justify-center text-black text-xs font-bold">
          {email.charAt(0).toUpperCase()}
        </span>
        <span className="text-xs text-neutral-400 truncate">{email}</span>
      </button>
    </div>
  );
}

export default function Sidebar({ email }: { email: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const [threads, setThreads] = useState<any[]>([]);
  const [search, setSearch] = useState("");

  useEffect(() => {
    fetch("/api/threads")
      .then((r) => r.json())
      .then((d) => setThreads(d.threads || []));
  }, [pathname]);

  const signOut = async () => {
    await createSupabaseBrowser().auth.signOut();
    router.push("/login");
  };

  const nav = [
    { href: "/chat", label: "New Research", icon: "＋" },
    { href: "/usage", label: "Usage & Costs", icon: "◔" },
    { href: "/settings", label: "API Key & Model", icon: "⚙" },
  ];

  return (
    <aside className="w-64 shrink-0 h-full border-r border-surface-border bg-surface-raised md:bg-surface-raised/40 flex flex-col">
      <div className="p-4 border-b border-surface-border">
        <Link href="/chat" className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-full bg-gradient-to-tr from-accent to-yellow-400" />
          <span className="font-bold text-neutral-100">
            Micro<span className="text-accent">Manus</span>
          </span>
        </Link>
      </div>

      <nav className="p-3 space-y-1">
        {nav.map((n) => (
          <Link
            key={n.href}
            href={n.href}
            className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm transition-colors ${
              pathname === n.href
                ? "bg-accent/15 text-accent"
                : "text-neutral-400 hover:text-neutral-200 hover:bg-white/5"
            }`}
          >
            <span>{n.icon}</span> {n.label}
          </Link>
        ))}
      </nav>

      <div className="px-4 pt-3 pb-1 text-xs uppercase tracking-wider text-neutral-600">
        Recent chats
      </div>
      <div className="px-3 pb-2">
        <input
          className="input-dark text-xs py-1.5"
          placeholder="Search chats…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      <div className="flex-1 overflow-y-auto px-3 space-y-0.5">
        {threads
          .filter((t) => t.title.toLowerCase().includes(search.toLowerCase()))
          .map((t) => (
          <div
            key={t.id}
            className="group flex items-center rounded-lg hover:bg-white/5"
          >
            <Link
              href={`/chat?thread=${t.id}`}
              className="flex-1 min-w-0 px-3 py-2 text-sm text-neutral-400 group-hover:text-neutral-200 truncate"
              title={t.title}
            >
              {t.title}
            </Link>
            <button
              title="Rename"
              onClick={async () => {
                const title = window.prompt("Rename chat", t.title);
                if (!title?.trim()) return;
                await fetch(`/api/threads/${t.id}`, {
                  method: "PATCH",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ title }),
                });
                setThreads((prev) =>
                  prev.map((x) => (x.id === t.id ? { ...x, title } : x))
                );
              }}
              className="hidden group-hover:block px-1 text-neutral-500 hover:text-accent text-xs"
            >
              ✎
            </button>
            <button
              title="Delete"
              onClick={async () => {
                if (!window.confirm(`Delete "${t.title}"?`)) return;
                await fetch(`/api/threads/${t.id}`, { method: "DELETE" });
                setThreads((prev) => prev.filter((x) => x.id !== t.id));
                if (window.location.search.includes(t.id)) router.push("/chat");
              }}
              className="hidden group-hover:block px-1.5 text-neutral-500 hover:text-red-400 text-xs"
            >
              🗑
            </button>
          </div>
        ))}
        {threads.length === 0 && (
          <p className="px-3 py-2 text-sm text-neutral-600">No chats yet</p>
        )}
      </div>

      <ProfileFooter email={email} onSignOut={signOut} />
    </aside>
  );
}
