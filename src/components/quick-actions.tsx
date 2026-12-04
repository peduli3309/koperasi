import Link from "next/link";

export type QuickAction = { href: string; label: string; hint: string };

/** Tombol cepat untuk Bendahara: besar, mudah ditekan di HP. */
export function QuickActions({ actions }: { actions: QuickAction[] }) {
  return (
    <section aria-label="Tindakan cepat" className="mb-8">
      <h2 className="font-display mb-3 text-lg font-semibold">Tindakan cepat</h2>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {actions.map((a) => (
          <li key={a.href + a.label}>
            <Link href={a.href} className="flex min-h-20 flex-col justify-between border border-line border-l-4 border-l-amber bg-white p-3 transition-colors hover:bg-paper active:bg-paper">
              <span className="font-medium leading-tight">{a.label}</span>
              <span className="mt-1 text-xs text-muted">{a.hint}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
