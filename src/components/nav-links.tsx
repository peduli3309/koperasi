"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export type NavLinkItem = { href: string; label: string; ready: boolean };
export type NavSection = { title: string; items: NavLinkItem[] };

export function NavLinks({ sections }: { sections: NavSection[] }) {
  const pathname = usePathname();
  const best = sections.flatMap((x) => x.items).filter((i) => pathname === i.href || pathname.startsWith(i.href + "/")).sort((a, b) => b.href.length - a.href.length)[0]?.href;
  return (
    <nav className="space-y-5">
      {sections.map((s) => (
        <div key={s.title}>
          <p className="mb-1 px-3 text-xs text-white/50">{s.title}</p>
          <ul>
            {s.items.map((i) => {
              const active = i.href === best;
              if (!i.ready) {
                return (
                  <li key={i.href} className="flex items-center justify-between px-3 py-1.5 text-sm text-white/35">
                    {i.label}<span className="text-xs">segera</span>
                  </li>
                );
              }
              return (
                <li key={i.href}>
                  <Link
                    href={i.href}
                    aria-current={active ? "page" : undefined}
                    className={`block border-l-2 px-3 py-1.5 text-sm ${
                      active ? "border-amber bg-white/10 text-white" : "border-transparent text-white/80 hover:bg-white/5"
                    }`}
                  >
                    {i.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
