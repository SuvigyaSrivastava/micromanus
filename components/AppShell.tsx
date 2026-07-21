"use client";
import { useState } from "react";
import Sidebar from "@/components/Sidebar";

export default function AppShell({
  email,
  children,
}: {
  email: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="flex h-screen overflow-hidden">
      {/* Desktop sidebar */}
      <div className="hidden md:block h-full">
        <Sidebar email={email} />
      </div>

      {/* Mobile drawer */}
      {open && (
        <div className="fixed inset-0 z-40 md:hidden">
          <div
            className="absolute inset-0 bg-black/60"
            onClick={() => setOpen(false)}
          />
          <div className="absolute left-0 top-0 h-full" onClick={() => setOpen(false)}>
            <Sidebar email={email} />
          </div>
        </div>
      )}

      <main className="flex-1 overflow-hidden flex flex-col min-w-0">
        {/* Mobile top bar */}
        <div className="md:hidden flex items-center gap-3 px-4 py-2.5 border-b border-surface-border bg-surface-raised/40">
          <button
            onClick={() => setOpen(true)}
            aria-label="Open menu"
            className="text-neutral-300 text-xl leading-none"
          >
            ☰
          </button>
          <span className="font-bold text-neutral-100 text-sm">
            Micro<span className="text-accent">Manus</span>
          </span>
        </div>
        <div className="flex-1 overflow-hidden">{children}</div>
      </main>
    </div>
  );
}
