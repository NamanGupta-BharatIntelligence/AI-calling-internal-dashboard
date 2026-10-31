"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/", label: "Insights" },
  { href: "/versions", label: "Versions" },
  { href: "/people", label: "People" },
];

export default function Header() {
  const path = usePathname();
  return (
    <aside className="lg:fixed lg:inset-y-0 lg:left-0 lg:w-56 border-b lg:border-b-0 lg:border-r border-[var(--line)] bg-[var(--surface)] z-20">
      <div className="flex lg:flex-col gap-2 lg:gap-6 items-center lg:items-stretch px-4 lg:px-4 py-3 lg:py-5">
        <div className="flex items-center gap-2 lg:px-2">
          <span className="w-2.5 h-2.5 rounded-sm bg-[var(--accent)]" />
          <span className="font-semibold tracking-tight">Wage Map</span>
        </div>
        <nav className="flex lg:flex-col gap-1 ml-auto lg:ml-0">
          {TABS.map((t) => (
            <Link key={t.href} href={t.href} className={"nav-link" + (path === t.href ? " on" : "")}>{t.label}</Link>
          ))}
        </nav>
      </div>
    </aside>
  );
}
