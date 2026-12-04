import Link from "next/link";

export function PublicShell({ title, intro, children }: { title: string; intro?: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto min-h-screen max-w-3xl px-6 py-10">
      <nav className="mb-10 flex flex-wrap items-center justify-between gap-3 text-sm">
        <div className="flex gap-5">
          <Link href="/" className="underline-offset-4 hover:underline">Simulasi pinjaman</Link>
          <Link href="/cek-saldo" className="underline-offset-4 hover:underline">Cek saldo</Link>
        </div>
        <Link href="/login" className="text-muted underline-offset-4 hover:underline">Masuk pengurus</Link>
      </nav>
      <h1 className="font-display border-b-[3px] border-double border-ink pb-3 text-3xl font-semibold tracking-tight">{title}</h1>
      {intro && <p className="mt-4 text-muted">{intro}</p>}
      <div className="mt-8">{children}</div>
    </div>
  );
}
