"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

const TABS = [
  { href: "/", label: "Insights" },
  { href: "/people", label: "People" },
  { href: "/matches", label: "Matches" },
  { href: "/exotel", label: "Exotel analytics" },
  { href: "/leaderboard", label: "Caller leaderboard" },
];

export default function Header() {
  const path = usePathname();
  const router = useRouter();
  const [preview, setPreview] = useState(false);
  useEffect(() => {
    const on = () => setPreview(true);
    window.addEventListener("preview-data", on);
    return () => window.removeEventListener("preview-data", on);
  }, []);
  return (
    <aside className="lg:fixed lg:inset-y-0 lg:left-0 lg:w-56 border-b lg:border-b-0 lg:border-r border-[var(--line)] bg-[var(--surface)] z-20">
      <div className="flex flex-wrap lg:flex-col gap-2 lg:gap-6 items-center lg:items-stretch px-4 lg:px-4 py-3 lg:py-5">
        <div className="flex items-center gap-2 lg:px-2">
          <span className="w-2.5 h-2.5 rounded-sm bg-[var(--accent)]" />
          <span className="font-semibold tracking-tight">sarvam-inbound</span>
        </div>
        <nav className="flex flex-wrap lg:flex-col gap-1 ml-auto lg:ml-0">
          {TABS.map((t) => (
            <Link key={t.href} href={t.href} className={"nav-link" + ((t.href === "/" ? path === "/" : path.startsWith(t.href)) ? " on" : "")}>{t.label}</Link>
          ))}
        </nav>
        <button className="hidden lg:block mx-2 text-left text-xs muted hover:text-[var(--ink)]" onClick={async () => { await fetch("/api/logout", { method: "POST" }); router.replace("/login"); router.refresh(); }}>Sign out</button>
        {preview && <div className="hidden lg:block mx-2 rounded-md bg-amber-100 text-amber-900 text-[11px] font-medium px-2 py-1.5 leading-snug">Preview data (mock API), not your database</div>}
      </div>
    </aside>
  );
}
