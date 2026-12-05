"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  { href: "/dashboard", label: "Ringkasan" },
  { href: "/potongan-gaji", label: "Potongan" },
  { href: "/bon", label: "Bon" },
  { href: "/pinjaman", label: "Pinjaman" },
  { href: "/operasional", label: "Kas" },
];

/** Bilah menu bawah untuk Bendahara di HP. */
export function MobileBar() {
  const pathname = usePathname();
  return (
    <nav aria-label="Menu cepat" className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-white md:hidden print:hidden" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
      <ul className="grid grid-cols-5">
        {ITEMS.map((i) => {
          const active = pathname === i.href || pathname.startsWith(i.href + "/");
          return (
            <li key={i.href}>
              <Link href={i.href} aria-current={active ? "page" : undefined}
                className={`flex min-h-14 items-center justify-center border-t-2 px-1 text-xs ${active ? "border-amber font-medium text-ink" : "border-transparent text-muted"}`}>{i.label}</Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
