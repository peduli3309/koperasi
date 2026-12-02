import Link from "next/link";

// Halaman depan publik. Kalkulator simulasi pinjaman & cek saldo diisi pada Bagian 4.
export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center px-6 py-16">
      <h1 className="font-display border-b-[3px] border-double border-ink pb-3 text-4xl font-semibold tracking-tight">
        Koperasi karyawan
      </h1>
      <p className="mt-5 text-lg text-muted">
        Hitung angsuran pinjaman dan cek saldo simpanan Anda. Fitur ini akan tersedia di halaman ini.
      </p>
      <div className="mt-8">
        <Link href="/login" className="btn-primary">Masuk untuk pengurus</Link>
      </div>
    </main>
  );
}
