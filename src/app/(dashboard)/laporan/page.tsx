import Link from "next/link";
import { requireProfile } from "@/lib/auth/session";
import { PageHeader } from "@/components/page-header";
import { createClient } from "@/lib/supabase/server";
import { formatRupiah } from "@/lib/format";

const REPORTS = [
  { href: "/laporan/buku-kas", title: "Buku kas harian", desc: "Setiap transaksi kas per hari dengan saldo berjalan. Potongan gaji dikelompokkan satu baris." },
  { href: "/laporan/rekonsiliasi", title: "Rekonsiliasi kas", desc: "Cocokkan saldo buku dengan kas fisik dan saldo bank. Selisih wajib dijelaskan." },
  { href: "/laporan/neraca", title: "Neraca", desc: "Aktiva dan Pasiva per hari ini, beserta catatan dan status keseimbangan." },
  { href: "/laporan/arus-kas", title: "Arus kas bulanan", desc: "Kas masuk dan keluar per jenis untuk setiap bulan dalam satu tahun." },
  { href: "/laporan/umur-piutang", title: "Umur piutang", desc: "Bon menurut lama keterlambatan, angsuran bulan lalu yang belum dibayar, dan tagihan setoran." },
  { href: "/laporan/kartu-anggota", title: "Kartu anggota", desc: "Riwayat lengkap satu anggota: modal, pinjaman, bon, dan tagihan." },
];

export default async function LaporanPage() {
  await requireProfile();
  const { data } = await (await createClient()).from("closing_snapshots").select("tahun,shu_bersih,kas_akhir").order("tahun", { ascending: false });
  const closed = (data ?? []) as { tahun: number; shu_bersih: number; kas_akhir: number }[];
  return (
    <>
      <PageHeader title="Laporan" description="Setiap laporan bisa dicetak. Laporan tutup buku tersedia sebagai halaman beku dan PDF LPJ." />
      <ul className="grid max-w-4xl gap-3 sm:grid-cols-2">
        {REPORTS.map((r) => (
          <li key={r.href}>
            <Link href={r.href} className="block h-full border border-line border-l-4 border-l-amber bg-white p-4 hover:bg-paper">
              <p className="font-display text-lg font-semibold">{r.title}</p>
              <p className="mt-1 text-sm text-muted">{r.desc}</p>
            </Link>
          </li>
        ))}
      </ul>

      <section className="mt-12 max-w-4xl">
        <h2 className="font-display mb-3 border-b border-line pb-2 text-lg font-semibold">Laporan tutup buku (LPJ)</h2>
        {closed.length === 0 ? <p className="text-sm text-muted">Belum ada tahun buku yang ditutup. Laporan beku dan PDF LPJ tersedia setelah Bendahara menutup buku.</p> : (
          <ul className="text-sm">{closed.map((c) => (
            <li key={c.tahun} className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-2">
              <span className="font-medium">Tahun {c.tahun}</span>
              <span className="tabular-nums text-muted">SHU {formatRupiah(c.shu_bersih)} · kas akhir {formatRupiah(c.kas_akhir)}</span>
              <span className="flex gap-4"><Link href={`/laporan/tutup-buku/${c.tahun}`} className="underline underline-offset-4">Lihat</Link><a href={`/api/lpj/${c.tahun}/pdf`} className="underline underline-offset-4">Unduh PDF</a></span>
            </li>))}</ul>
        )}
      </section>
    </>
  );
}
