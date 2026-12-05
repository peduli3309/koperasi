import Link from "next/link";
import { requireProfile } from "@/lib/auth/session";
import { PageHeader } from "@/components/page-header";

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
  return (
    <>
      <PageHeader title="Laporan" description="Setiap laporan bisa dicetak. Laporan tutup buku dan PDF LPJ menyusul di Bagian 6." />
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
    </>
  );
}
