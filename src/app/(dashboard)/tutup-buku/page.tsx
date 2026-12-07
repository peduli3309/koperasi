import Link from "next/link";
import { requireProfile } from "@/lib/auth/session";
import { canWriteTransactions } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";
import { formatRupiah, formatTanggal, todayJakarta } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { ActionForm } from "@/components/action-form";
import { tutupBuku, batalkanBayarShu } from "@/features/tutup-buku/actions";
import { RincianRow } from "@/app/(dashboard)/tutup-buku/rincian-modal";
import { BayarShuForm, type PayRow } from "./bayar-shu-form";

/* eslint-disable @typescript-eslint/no-explicit-any */
const Rp = (n: unknown) => formatRupiah(Number(n ?? 0));
const H2 = ({ children, note }: { children: React.ReactNode; note?: string }) => (
  <div className="mb-3 border-b border-line pb-2"><h2 className="font-display text-lg font-semibold">{children}</h2>{note && <p className="mt-1 text-sm text-muted">{note}</p>}</div>
);
const KV = ({ k, v, strong }: { k: string; v: unknown; strong?: boolean }) => (
  <tr className={strong ? "border-t-[3px] border-double border-ink font-medium" : "border-b border-line"}><td className="py-1.5 pr-4">{k}</td><td className="py-1.5 text-right tabular-nums">{Rp(v)}</td></tr>
);
const TIPE: Record<string, string> = { shu_anggota: "SHU anggota", dana_pengurus: "Honor / dana pengurus" };

export default async function TutupBukuPage() {
  const me = await requireProfile(["bendahara", "super_admin"]);
  const writer = canWriteTransactions(me.role);
  const supabase = await createClient();
  const today = todayJakarta();

  const [fyRes, snaps, unpaid, paid] = await Promise.all([
    supabase.from("fiscal_years").select("tahun,bulan_libur").eq("status", "terbuka").order("tahun").limit(1).maybeSingle(),
    supabase.from("closing_snapshots").select("tahun,shu_bersih,kas_akhir,created_at").order("tahun", { ascending: false }),
    supabase.from("shu_payouts").select("id,tahun,tipe,nominal,members(nama)").is("tanggal_dibayar", null).order("tahun").order("tipe"),
    supabase.from("shu_payouts").select("id,tahun,tipe,nominal,tanggal_dibayar,members(nama)").not("tanggal_dibayar", "is", null).order("tanggal_dibayar", { ascending: false }).limit(10),
  ]);
  const fy = fyRes.data as { tahun: number; bulan_libur: number | null } | null;
  const unpaidRows: PayRow[] = ((unpaid.data ?? []) as any[]).map((p) => ({
    id: p.id, nominal: Number(p.nominal), label: `${TIPE[p.tipe]} ${p.tahun}${p.members?.nama ? ` · ${p.members.nama}` : p.tipe === "shu_anggota" ? " · (total saldo awal)" : ""}`,
  }));

  let calc: any = null, err: string | null = null, extra = { overdue: 0, dues: 0, rekon: null as string | null };
  if (fy) {
    const [pv, od, du, rk] = await Promise.all([
      supabase.rpc("rpc_preview_tutup_buku", { p_tahun: fy.tahun }),
      supabase.from("v_bons").select("id", { count: "exact", head: true }).eq("status", "jatuh_tempo"),
      supabase.from("v_member_dues").select("id", { count: "exact", head: true }).eq("lunas", false),
      supabase.from("kas_reconciliations").select("tanggal").order("tanggal", { ascending: false }).limit(1).maybeSingle(),
    ]);
    if (pv.error) err = pv.error.message; else calc = pv.data;
    extra = { overdue: od.count ?? 0, dues: du.count ?? 0, rekon: rk.data?.tanggal ?? null };
  }
  const aktif = ((calc?.anggota ?? []) as any[]).filter((a) => !a.is_keluar);

  return (
    <>
      <PageHeader title="Tutup buku" description="Hitung SHU sesuai ART, bekukan laporan tahun, dan buka tahun berikutnya." />

      {!fy ? <p className="border-l-2 border-amber bg-white px-4 py-3 text-sm">Tidak ada tahun buku terbuka.</p> : err ? (
        <p role="alert" className="border-l-4 border-danger px-4 py-3 text-sm text-danger">Pratinjau gagal: {err}</p>
      ) : calc && (
        <>
          <section className="mb-10">
            <H2 note="Pratinjau menghitung ulang setiap kali halaman dibuka dan belum menyimpan apa pun. Klik baris rincian untuk melihat daftar transaksi.">Pratinjau tahun {fy.tahun}</H2>
            <div className="grid gap-8 md:grid-cols-2">
              <table className="w-full text-sm"><caption className="mb-1 text-left font-medium">Laporan rugi laba</caption><tbody>
                <RincianRow tahun={fy.tahun} rincianKey="bagi_hasil_pinjaman" label="Bagi hasil pinjaman" value={calc.pendapatan.bagi_hasil_pinjaman} />
                <RincianRow tahun={fy.tahun} rincianKey="bagi_hasil_pelunasan" label="Bagi hasil pelunasan pinjaman" value={calc.pendapatan.bagi_hasil_pelunasan} />
                <RincianRow tahun={fy.tahun} rincianKey="bagi_hasil_bank" label="Bagi hasil rekening bank" value={calc.pendapatan.bagi_hasil_bank} />
                <RincianRow tahun={fy.tahun} rincianKey="pendapatan_lain" label="Pendapatan lain" value={calc.pendapatan.pendapatan_lain} />
                <KV k="Jumlah pendapatan" v={calc.total_pendapatan} />
                <RincianRow tahun={fy.tahun} rincianKey="pengeluaran" label="Jumlah pengeluaran" value={calc.total_pengeluaran} />
                <KV k="SHU / laba bersih" v={calc.shu_bersih} strong />
              </tbody></table>
              <table className="w-full text-sm"><caption className="mb-1 text-left font-medium">Pembagian SHU</caption><tbody>
                <KV k="Dana cadangan (disertakan modal)" v={calc.alokasi.cadangan} /><KV k="Dana pengurus" v={calc.alokasi.pengurus} />
                <KV k="Dana jasa anggota" v={calc.alokasi.jasa_anggota} /><KV k="Dana sosial" v={calc.alokasi.sosial} />
                <KV k="— jasa anggota: berdasarkan modal" v={calc.dana_jasa.modal} /><KV k="— jasa anggota: berdasarkan jasa pinjaman" v={calc.dana_jasa.partisipasi} />
                <RincianRow tahun={fy.tahun} rincianKey="jasa_bon" label="Jasa bon dibagi rata (di luar SHU)" value={calc.dana_jasa.bon} />
                <KV k="Honor pengurus dibayar (dibulatkan)" v={calc.pengurus.dibayar} />
                <KV k="Sisa honor → dana sosial" v={calc.pengurus.sisa_honor} />
              </tbody></table>
            </div>
          </section>

          <section className="mb-10">
            <H2 note={`${calc.jumlah_anggota_aktif} anggota aktif ikut dibagi. Hak dibulatkan ke bawah; pecahan menjadi tambahan modal.`}>Pembagian per anggota</H2>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-left text-xs">
                <thead className="border-b-2 border-ink"><tr>{["Anggota", "Modal sebelum SHU", "Bagi hasil modal", "Bagi hasil jasa", "Bon", "Hak total", "Diterima tunai", "Pecahan", "Modal akhir"].map((h, i) => <th key={h} className={`py-2 pr-3 font-medium ${i ? "text-right" : ""}`}>{h}</th>)}</tr></thead>
                <tbody>
                  {aktif.map((a) => (
                    <tr key={a.member_id} className="border-b border-line">
                      <td className="py-1.5 pr-3">{a.nama}</td>
                      {[a.modal_sebelum_shu, a.bagi_modal, a.bagi_jasa, a.bagi_bon, a.hak, a.diterima, a.pecahan, a.modal_akhir].map((v, i) => <td key={i} className="py-1.5 pr-3 text-right tabular-nums">{Number(v).toLocaleString("id-ID")}</td>)}
                    </tr>
                  ))}
                </tbody>
                <tfoot><tr className="border-t-[3px] border-double border-ink font-medium"><td className="pt-2 pr-3">Jumlah</td>
                  {["modal_sebelum_shu", "bagi_modal", "bagi_jasa", "bagi_bon", "hak", "diterima", "pecahan", "modal_akhir"].map((k) => <td key={k} className="pt-2 pr-3 text-right tabular-nums">{aktif.reduce((s, a) => s + Number(a[k]), 0).toLocaleString("id-ID")}</td>)}</tr></tfoot>
              </table>
            </div>
          </section>

<section className="mb-10">
  <H2 note="Setelah tutup buku, Aktiva harus sama dengan Pasiva. Bila tidak, tutup buku ditolak.">Neraca setelah tutup buku</H2>
  <div className="grid gap-8 md:grid-cols-2">
    <table className="w-full text-sm"><caption className="mb-1 text-left font-medium">Aktiva</caption><tbody>
      <KV k="Kas dan bank" v={calc.neraca.kas} />
      <RincianRow tahun={fy.tahun} rincianKey="piutang_bon" label="Piutang bon" value={calc.neraca.piutang_bon} />
      <RincianRow tahun={fy.tahun} rincianKey="piutang_pinjaman" label="Piutang pinjaman (sisa pokok)" value={calc.neraca.piutang_pinjaman} />
      <KV k="Jumlah aktiva" v={calc.neraca.total_aktiva} strong />
    </tbody></table>
    <table className="w-full text-sm"><caption className="mb-1 text-left font-medium">Pasiva</caption><tbody>
      <RincianRow tahun={fy.tahun} rincianKey="modal_anggota" label="Modal anggota (setelah SHU disertakan)" value={calc.neraca.modal_anggota} />
      <RincianRow tahun={fy.tahun} rincianKey="dana_sosial" label="Dana sosial" value={calc.neraca.dana_sosial} />
      <RincianRow tahun={fy.tahun} rincianKey="hutang_shu" label="Hutang SHU & honor belum dibayar" value={calc.neraca.hutang_shu} />
      {Number(calc.neraca.selisih_saldo_awal) !== 0 && <KV k="Selisih saldo awal" v={calc.neraca.selisih_saldo_awal} />}
      <KV k="Jumlah pasiva" v={calc.neraca.total_pasiva} strong />
    </tbody></table>
  </div>
  <p role="status" className={`mt-4 border-l-4 px-4 py-2 text-sm ${calc.seimbang ? "border-ok text-ok" : "border-danger text-danger"}`}>
    {calc.seimbang ? "Seimbang: tutup buku dapat dilakukan." : `Tidak seimbang (selisih ${Rp(calc.selisih)}). Periksa Rekonsiliasi kas, saldo awal, dan transaksi tahun ini sebelum menutup buku.`}
  </p>
</section>

          <section className="mb-12 max-w-2xl">
            <H2>Sebelum menutup buku</H2>
            <ul className="mb-5 space-y-1 text-sm">
              <li className={fy.bulan_libur ? "text-ok" : "text-amber"}>{fy.bulan_libur ? "Bulan libur sudah ditetapkan." : "Bulan libur belum ditetapkan."}</li>
              <li className={extra.rekon ? "text-ok" : "text-amber"}>{extra.rekon ? `Rekonsiliasi kas terakhir ${formatTanggal(extra.rekon)}. Pastikan dilakukan per 31 Desember.` : "Belum pernah ada rekonsiliasi kas."}</li>
              <li className={extra.overdue ? "text-amber" : "text-ok"}>{extra.overdue ? `${extra.overdue} bon jatuh tempo belum dibereskan.` : "Tidak ada bon jatuh tempo."}</li>
              <li className={extra.dues ? "text-amber" : "text-ok"}>{extra.dues ? `${extra.dues} tagihan setoran anggota belum dibayar (tidak memengaruhi neraca).` : "Tidak ada tagihan setoran."}</li>
              <li className="text-muted">Tutup buku bersifat permanen. Transaksi tahun {fy.tahun} tidak dapat diubah lagi; koreksi dilakukan sebagai transaksi tahun berikutnya. Lakukan segera setelah 31 Desember, sebelum mencatat transaksi Januari.</li>
            </ul>
            {writer ? (
              <ActionForm action={tutupBuku} submitLabel={`Tutup buku ${fy.tahun}`} variant="danger" disabled={!calc.seimbang}
                confirmText={`Tutup buku ${fy.tahun}? Tindakan ini permanen.`}>
                <input type="hidden" name="tahun" value={fy.tahun} />
                <label className="label" htmlFor="tb-k">Ketik {fy.tahun} untuk konfirmasi</label>
                <input id="tb-k" name="konfirmasi" required inputMode="numeric" autoComplete="off" className="input max-w-xs" />
              </ActionForm>
            ) : <p className="text-sm text-muted">Hanya Bendahara yang dapat menutup buku.</p>}
          </section>
        </>
      )}

      <section className="mb-12">
        <H2 note="Kas baru berkurang saat pembayaran dicatat, bukan saat tutup buku.">Pembayaran SHU & honor</H2>
        {unpaidRows.length === 0 ? <p className="text-sm text-muted">Tidak ada hutang SHU atau honor.</p> : <BayarShuForm rows={unpaidRows} today={today} editable={writer} />}
        {((paid.data ?? []) as any[]).length > 0 && (
          <div className="mt-6"><p className="mb-1 text-sm font-medium">Dibayar terakhir</p>
            <table className="w-full max-w-2xl text-sm"><tbody>{((paid.data ?? []) as any[]).map((p) => (
              <tr key={p.id} className="border-b border-line"><td className="py-1.5 pr-3 whitespace-nowrap">{formatTanggal(p.tanggal_dibayar)}</td>
                <td className="py-1.5 pr-3">{TIPE[p.tipe]} {p.tahun}{p.members?.nama && ` · ${p.members.nama}`}</td><td className="py-1.5 pr-3 text-right tabular-nums">{Rp(p.nominal)}</td>
                <td className="py-1.5 text-right">{writer && <ActionForm action={batalkanBayarShu} submitLabel="Batalkan" variant="danger" confirmText="Batalkan pembayaran ini?"><input type="hidden" name="id" value={p.id} /></ActionForm>}</td></tr>))}</tbody></table></div>
        )}
      </section>

      <section>
        <H2>Tahun buku yang sudah ditutup</H2>
        {((snaps.data ?? []) as any[]).length === 0 ? <p className="text-sm text-muted">Belum ada.</p> : (
          <ul className="text-sm">{((snaps.data ?? []) as any[]).map((s) => (
            <li key={s.tahun} className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-2 max-w-2xl"><span><Link href={`/laporan/tutup-buku/${s.tahun}`} className="font-medium underline underline-offset-4">Tahun {s.tahun}</Link> <a href={`/api/lpj/${s.tahun}/pdf`} className="ml-3 underline underline-offset-4">Unduh PDF</a></span><span className="tabular-nums">SHU {Rp(s.shu_bersih)} · kas akhir {Rp(s.kas_akhir)}</span></li>))}</ul>
        )}
      </section>
    </>
  );
}