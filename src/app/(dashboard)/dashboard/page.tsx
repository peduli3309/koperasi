import Link from "next/link";
import { requireProfile } from "@/lib/auth/session";
import { canWriteTransactions, ROLE_LABEL } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";
import { formatRupiah, NAMA_BULAN } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { QuickActions, type QuickAction } from "@/components/quick-actions";

/* eslint-disable @typescript-eslint/no-explicit-any */
const Rp = (n: unknown) => formatRupiah(Number(n ?? 0));

const Row = ({ label, value, sub, strong }: { label: string; value: unknown; sub?: boolean; strong?: boolean }) => (
  <tr className={strong ? "border-t-[3px] border-double border-ink font-medium" : "border-b border-line"}>
    <td className={`py-1.5 pr-4 ${sub ? "pl-4 text-muted" : ""}`}>{label}</td>
    <td className="py-1.5 text-right tabular-nums">{Rp(value)}</td>
  </tr>
);

const H2 = ({ children, note }: { children: React.ReactNode; note?: string }) => (
  <div className="mb-3 border-b border-line pb-2">
    <h2 className="font-display text-lg font-semibold">{children}</h2>
    {note && <p className="mt-1 text-sm text-muted">{note}</p>}
  </div>
);

const QUICK: QuickAction[] = [
  { href: "/bon?baru=1", label: "Bon baru", hint: "catat pinjaman bon" },
  { href: "/bon", label: "Bayar bon", hint: "penuh atau cicil" },
  { href: "/potongan-gaji", label: "Potongan gaji", hint: "wajib + angsuran bulanan" },
  { href: "/pinjaman/pelunasan", label: "Pelunasan pinjaman", hint: "anggota melunasi langsung" },
  { href: "/pinjaman/perbarui", label: "Perbarui pinjaman", hint: "tutup lama + baru" },
  { href: "/operasional#bank", label: "Catatan bank", hint: "bunga, admin, pajak" },
  { href: "/operasional", label: "Pengeluaran", hint: "biaya operasional" },
  { href: "/anggota", label: "Anggota baru", hint: "tambah + tagihan setoran" },
  { href: "/laporan/rekonsiliasi", label: "Cek kas", hint: "cocokkan saldo" },
];

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const me = await requireProfile();
  const writer = canWriteTransactions(me.role);
  const { denied } = await searchParams;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("rpc_ringkasan", {});
  const r: any = data;

  const header = <PageHeader title="Ringkasan" description={`Masuk sebagai ${me.nama} (${ROLE_LABEL[me.role]})`} />;
  const deniedNote = denied && <p role="alert" className="mb-5 border-l-2 border-danger bg-white px-4 py-3 text-sm text-danger">Peran Anda tidak memiliki akses ke halaman tersebut.</p>;

  if (error) return <>{header}{deniedNote}<p role="alert" className="text-danger">Gagal memuat ringkasan: {error.message}</p></>;
  if (!r?.ada_tahun_buku) {
    return (<>{header}{deniedNote}
      <p className="border-l-2 border-amber bg-white px-4 py-3 text-sm">Belum ada tahun buku terbuka. {writer ? <>Selesaikan <Link href="/saldo-awal" className="underline underline-offset-4">saldo awal</Link> lalu kunci data awal.</> : "Menunggu Bendahara menyelesaikan saldo awal."}</p></>);
  }

  const n = r.neraca, a = n.aktiva, p = n.pasiva, lr = r.laba_rugi;
  const seimbang = Number(n.selisih) === 0;
  const bulanan: any[] = r.pendapatan_bulanan ?? [];
  const totalBulan = (b: any) => Number(b.jasa_pinjaman) + Number(b.pinalti) + Number(b.bank_lain) + Number(b.jasa_bon);
  const maxBulan = Math.max(1, ...bulanan.map(totalBulan));
  const totalPendapatan = Number(lr.total_pendapatan) + Number(lr.jasa_bon_di_luar_shu);

  return (
    <>
      {header}
      {deniedNote}

      {r.peringatan?.length > 0 && (
        <ul className="mb-8 space-y-1" aria-label="Perlu perhatian">
          {r.peringatan.map((w: string) => <li key={w} className="border-l-2 border-amber bg-white px-4 py-2 text-sm">{w}</li>)}
        </ul>
      )}

      {writer && <QuickActions actions={QUICK} />}

      <section className="mb-12">
        <H2 note={`Posisi per hari ini, tahun buku ${r.tahun}. Aktiva harus sama dengan Pasiva.`}>Posisi saat ini</H2>
        <div className="grid gap-8 md:grid-cols-2">
          <table className="w-full text-sm">
            <caption className="mb-1 text-left font-medium">Aktiva (yang dimiliki koperasi)</caption>
            <tbody>
              <Row label="Kas dan bank" value={a.kas} />
              <Row label="Kas awal tahun" value={n.kas_awal} sub />
              <Row label="Kas bebas (kas − dana sosial − hutang SHU)" value={n.kas_bebas} sub />
              <Row label="Piutang bon (sisa)" value={a.piutang_bon} />
              <Row label="Piutang pinjaman (sisa pokok)" value={a.piutang_pinjaman} />
              <Row label="Total aktiva" value={a.total} strong />
            </tbody>
          </table>
          <table className="w-full text-sm">
            <caption className="mb-1 text-left font-medium">Pasiva (sumber dananya)</caption>
            <tbody>
              <Row label="Modal awal tahun" value={p.modal_awal} sub />
              <Row label="+ Setoran simpanan tahun ini" value={p.setoran_tahun_ini} sub />
              <Row label="− Pengambilan / modal keluar" value={p.pengurangan_tahun_ini} sub />
              <Row label="Modal anggota" value={p.modal_anggota} />
              <Row label="Dana sosial" value={p.dana_sosial} />
              <Row label="Hutang SHU belum dibayar" value={p.hutang_shu} />
              <Row label="Laba berjalan (belum dibagi)" value={p.laba_berjalan} />
              <Row label="Jasa bon (di luar SHU)" value={p.jasa_bon_belum_dibagi} />
              {Number(p.selisih_saldo_awal) !== 0 && <Row label="Selisih saldo awal (belum teridentifikasi)" value={p.selisih_saldo_awal} />}
              <Row label="Total pasiva" value={p.total} strong />
            </tbody>
          </table>
        </div>
        <p role="status" className={`mt-4 border-l-4 px-4 py-2 text-sm ${seimbang ? "border-ok text-ok" : "border-danger text-danger"}`}>
          {seimbang ? "Seimbang: Aktiva sama dengan Pasiva." : `Tidak seimbang. Aktiva ${Number(n.selisih) > 0 ? "lebih besar" : "lebih kecil"} ${Rp(Math.abs(Number(n.selisih)))} dari Pasiva. Periksa transaksi terakhir atau saldo awal.`}
        </p>
      </section>

      <section className="mb-12">
        <H2 note="Jasa pinjaman, pinalti pelunasan, bagi hasil bank, dan jasa bon yang sudah diterima.">Pendapatan berjalan {r.tahun}</H2>
        <div className="mb-6 grid max-w-3xl grid-cols-2 gap-4 sm:grid-cols-4">
          <div><p className="text-sm text-muted">Total pendapatan</p><p className="font-display text-2xl font-semibold tabular-nums">{Rp(totalPendapatan)}</p></div>
          <div><p className="text-sm text-muted">Pengeluaran</p><p className="font-display text-2xl font-semibold tabular-nums">{Rp(lr.total_pengeluaran)}</p></div>
          <div><p className="text-sm text-muted">Laba berjalan (calon SHU)</p><p className={`font-display text-2xl font-semibold tabular-nums ${Number(lr.laba_berjalan) < 0 ? "text-danger" : ""}`}>{Rp(lr.laba_berjalan)}</p></div>
          <div><p className="text-sm text-muted">Jasa bon (di luar SHU)</p><p className="font-display text-2xl font-semibold tabular-nums">{Rp(lr.jasa_bon_di_luar_shu)}</p></div>
        </div>
        <div className="grid gap-8 md:grid-cols-2">
          <table className="w-full text-sm">
            <caption className="mb-1 text-left font-medium">Rincian</caption>
            <tbody>
              <Row label="Bagi hasil pinjaman (jasa)" value={lr.bagi_hasil_pinjaman} />
              <Row label="Bagi hasil pelunasan (pinalti)" value={lr.bagi_hasil_pelunasan} />
              <Row label="Bagi hasil rekening bank" value={lr.bagi_hasil_bank} />
              <Row label="Pendapatan lain" value={lr.pendapatan_lain} />
              <Row label="Jumlah pendapatan" value={lr.total_pendapatan} strong />
              {r.pengeluaran_per_kategori?.map((k: any) => <Row key={k.kategori} label={`Pengeluaran: ${k.kategori}`} value={k.total} sub />)}
            </tbody>
          </table>
          <div>
            <p className="mb-1 text-sm font-medium">Per bulan</p>
            <ul className="space-y-1 text-sm">
              {bulanan.map((b) => (
                <li key={b.bulan} className="grid grid-cols-[2.5rem_1fr_6.5rem] items-center gap-2">
                  <span className="text-muted">{NAMA_BULAN[b.bulan - 1].slice(0, 3)}</span>
                  <span className="block h-3 bg-line"><span className="block h-3 bg-brand" style={{ width: `${(totalBulan(b) / maxBulan) * 100}%` }} /></span>
                  <span className="text-right tabular-nums">{totalBulan(b) > 0 ? Rp(totalBulan(b)) : "—"}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="mb-12">
        <H2 note="Pendapatan dan pengeluaran tiap tahun buku di aplikasi. Tahun yang sudah ditutup tidak berubah lagi.">Pendapatan per tahun</H2>
        <div className="overflow-x-auto">
          <table className="w-full max-w-3xl text-left text-sm">
            <thead className="border-b-2 border-ink"><tr>
              <th className="py-2 pr-4 font-medium">Tahun</th><th className="py-2 pr-4 text-right font-medium">Pendapatan</th>
              <th className="py-2 pr-4 text-right font-medium">Pengeluaran</th><th className="py-2 pr-4 text-right font-medium">Laba</th><th className="py-2 text-right font-medium">Jasa bon</th>
            </tr></thead>
            <tbody>
              {r.pendapatan_tahunan.map((y: any) => (
                <tr key={y.tahun} className="border-b border-line">
                  <td className="py-2 pr-4">{y.tahun}<span className="ml-2 text-xs text-muted">{y.status === "ditutup" ? "ditutup" : "berjalan"}</span></td>
                  <td className="py-2 pr-4 text-right tabular-nums">{Rp(y.pendapatan)}</td>
                  <td className="py-2 pr-4 text-right tabular-nums">{Rp(y.pengeluaran)}</td>
                  <td className="py-2 pr-4 text-right font-medium tabular-nums">{Rp(y.laba)}</td>
                  <td className="py-2 text-right tabular-nums">{Rp(y.jasa_bon)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mb-12">
        <H2>Gambaran operasional</H2>
        <dl className="grid max-w-4xl grid-cols-2 gap-x-6 gap-y-5 text-sm sm:grid-cols-4">
          {[
            ["Anggota aktif", r.anggota.aktif, `${r.anggota.baru_tahun_ini} baru · ${r.anggota.keluar_tahun_ini} keluar`],
            ["Peminjam aktif", r.anggota.peminjam_aktif, `${r.pinjaman.hampir_lunas_3_bulan} hampir lunas`],
            ["Tagihan angsuran / bulan", Rp(r.pinjaman.tagihan_bulanan_pokok_jasa), "pokok + jasa"],
            ["Estimasi simpanan wajib / bulan", Rp(r.pinjaman.estimasi_wajib_bulanan), "semua anggota aktif"],
            ["Bon belum lunas", Rp(Number(r.bon.aktif_nominal) + Number(r.bon.jatuh_tempo_nominal)), `${r.bon.aktif_jumlah + r.bon.jatuh_tempo_jumlah} bon`],
            ["Bon jatuh tempo", Rp(r.bon.jatuh_tempo_nominal), `${r.bon.jatuh_tempo_jumlah} bon`],
            ["Tagihan setoran anggota baru", Rp(r.tagihan_anggota.total), `${r.tagihan_anggota.jumlah_anggota} anggota`],
            ["Saldo dana sosial", Rp(r.dana_sosial.saldo), `${r.dana_sosial.santunan_tahun_ini_jumlah} santunan tahun ini`],
          ].map(([k, v, s]) => <div key={String(k)}><dt className="text-muted">{k}</dt><dd className="font-display text-xl font-semibold tabular-nums">{String(v)}</dd><dd className="text-xs text-muted">{s}</dd></div>)}
        </dl>
      </section>

      {(r.bon.daftar_jatuh_tempo?.length > 0 || r.tagihan_anggota.daftar?.length > 0) && (
        <section className="mb-12 grid gap-8 md:grid-cols-2">
          {r.bon.daftar_jatuh_tempo?.length > 0 && (
            <div>
              <H2>Bon jatuh tempo</H2>
              <ul className="text-sm">{r.bon.daftar_jatuh_tempo.map((b: any, i: number) => (
                <li key={i} className="flex justify-between border-b border-line py-1.5"><span>{b.nama}<span className="ml-2 text-danger">{b.hari_terlambat} hari</span></span><span className="tabular-nums">{Rp(b.sisa)}</span></li>
              ))}</ul>
              {writer && <Link href="/bon" className="mt-2 inline-block text-sm underline underline-offset-4">Kelola bon</Link>}
            </div>
          )}
          {r.tagihan_anggota.daftar?.length > 0 && (
            <div>
              <H2>Tagihan setoran belum dibayar</H2>
              <ul className="text-sm">{r.tagihan_anggota.daftar.map((t: any, i: number) => (
                <li key={i} className="flex justify-between border-b border-line py-1.5"><span>{t.nama}</span><span className="tabular-nums">{Rp(t.total)}</span></li>
              ))}</ul>
            </div>
          )}
        </section>
      )}
    </>
  );
}
