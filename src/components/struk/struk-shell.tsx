"use client";

import Link from "next/link";

type Props = {
  title: string;
  subtitle?: string;
  backHref: string;
  backLabel?: string;
  children: React.ReactNode;
};

export function StrukShell({
  title,
  subtitle,
  backHref,
  backLabel = "Kembali",
  children,
}: Props) {
  return (
    <div className="mx-auto max-w-md py-6">
      <div className="mb-4 flex items-center justify-between gap-2 print:hidden">
        <Link href={backHref} className="btn-quiet text-sm">
          ← {backLabel}
        </Link>
        <button type="button" onClick={() => window.print()} className="btn-primary text-sm">
          Cetak struk
        </button>
      </div>

      <article className="border border-line bg-white p-6 text-sm text-ink print:border-0 print:p-0">
        <header className="border-b border-dashed border-line pb-4 text-center">
          <p className="text-xs font-medium uppercase tracking-wider text-muted">
            Koperasi Pegawai
          </p>
          <h1 className="mt-1 font-display text-lg font-semibold">{title}</h1>
          {subtitle && <p className="mt-0.5 text-xs text-muted">{subtitle}</p>}
        </header>

        <div className="py-4">{children}</div>

        <footer className="border-t border-dashed border-line pt-4 text-xs text-muted">
          <p>Simpan struk ini sebagai tanda bukti transaksi resmi koperasi.</p>
        </footer>
      </article>
    </div>
  );
}