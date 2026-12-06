import Link from "next/link";
import { requireProfile } from "@/lib/auth/session";
import { canWriteTransactions } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";
import { formatRupiah, formatTanggal, todayJakarta } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { ActionForm } from "@/components/action-form";
import { batalkanBayarShu, tutupBuku } from "@/features/tutup-buku/actions";
import { BayarShuForm, type Hutang } from "./bayar-shu-form";

/* eslint-disable @typescript-eslint/no-explicit-any */
const Rp = (n: unknown) => formatRupiah(Number(n ?? 0));
const H2 = ({ n, children, note }: { n: number; children: React.ReactNode; note?: string }) => (
  <div className="mb-3 border-b border-line pb-2"><h2 className="font-display flex items-baseline gap-3 text-lg font-semibold"><span className="text-amber">{n}</span>{children}</h2>{note && <p className="mt-1 text-sm text-muted">{note}</p>}</div>
);
const Row = ({ label, value, strong, sub }: { label: string; value: unknown; strong?: boolean; sub?: boolean }) => (
  <tr className={strong ? "border-t-[3px] border-double border-ink font-medium" : "border-b border-line"}>
    <td className={`py-1.5 pr-4 ${sub ? "pl-4 text-muted" : ""}`}>{label}</td><td className="py-1.5 text-right tabular-nums">{Rp(value)}</td></tr>
);

export default async function TutupBukuPage() {
  const me = await requireProfile(["bendahara", "super_admin"]);
  const writer = canWriteTransactions(me.role);
  const supabase = await createClient();
  const today = todayJakarta();

  const [fyRes, closedRes, payRes] = await Promise.all([
    supabase.from("fiscal_years").select("tahun,bulan_libur").eq("status", "terbuka").order("tahun").limit(1).maybeSingle(),
    supabase.from("closing_snapshots").select("tahun,shu_bersih,total_pendapatan,created_at").order("tahun", { ascending: false }),
    supabase.from("shu_payouts").select("id,tahun,tipe,nominal,tanggal_dibayar,members(nama)").order("tahun", { ascending: false }).order("tipe"),
  ]);
  const fy = fyRes.data as { tahun: number; bulan_libur: number | null } | null;
  const closed = (closedRes.data ?? []) as { tahun: number; shu_bersih: number; total_pendapatan: number }[];
  const pays = (payRes.data ?? []) as unknown as { id: string; tahun: number; tipe: string; nominal: number; tanggal_dibayar: string | null; members: { nama: string } | null }[];
  const label = (p: (typeof pays)[number]) => (p.tipe === "dana_pengurus" ? "Honor / dana pengurus" : p.members?.nama ?? "SHU anggota (saldo awal)");
  const unpaid: Hutang[] = pays.filter((p) => !p.tanggal_dibayar).map((p) => ({ id: p.id, label: label(p), tahun: p.tahun, nominal: p.nominal }));
  const paid = pays.filter((p) => p.tanggal_dibayar).slice(0, 15);

  let r: any = null, err: string | null = null;
  const checks: { ok: boolean; text: string }[] = [];
  if (fy) {
    const [prev, bons, dues, rek] = await Promise.all([
      supabase.rpc("rpc_preview_tutup_buku", { p_tahun: fy.tahun }),
      supabase.from("v_bons").select("id", { count: "exact", head: true }).eq("status", "jatuh_tempo"),
      supabase.from("v_member_dues").select("id", { count: "exact", head: true }).eq("lunas", false),
      supabase.from("kas_reconciliations").select("tanggal,selisih").order("tanggal", { ascending: false }).limit(1).maybeSingle(),
    ]);
    if (prev.error) err = prev.error.message; else r = prev.data;
    checks.push({ ok: !!r?.seimbang, text: r?.seimbang ? "Neraca setelah tutup buku seimbang" : "Neraca setelah tutup buku TIDAK seimbang (tutup buku akan ditolak)" });
    checks.push({ ok: !!rek.data && Number(rek.data.selisih) === 0, text: rek.data ? `Rekonsiliasi kas terakhir ${formatTanggal(rek.data.tanggal)}${Number(rek.data.selisih) === 0 ? " cocok" : ` berselisih ${Rp(rek.data.selisih)}`}` : "Belum ada rekonsiliasi kas (disarankan dilakukan dulu)" });
    checks.push({ ok: (bons.count ?? 0) === 0, text: (bons.count ?? 0) === 0 ? "Tidak ada bon jatuh tempo" : `${bons.count} bon jatuh tempo belum diselesaikan` });
    checks.push({ ok: (dues.count ?? 0) === 0, text: (dues.count ?? 0) === 0 ? "Tidak ada tagihan setoran tertunggak" : `${dues.count} tagihan setoran anggota belum dibayar` });
    checks.push({ ok: fy.bulan_libur != null, text: fy.bulan_libur != null ? "Bulan libur tercatat" : "Bulan libur belum ditetapkan" });
  }
  const anggota: any[] = r?.anggota ?? [];
  const aktif = anggota.filter((a) => !a.is_keluar);

  return (
    <>
      <PageHeader title="Tutup buku" description="Hitung SHU sesuai ART, bekukan laporan tahun berjalan, dan buka tahun berikutnya." />

      {!fy ? <p className="mb-10 border-l-2 border-amber bg-white px-4 py-3 text-sm">Tidak ada tahun buku terbuka.</p> : (
        <>
          <section className="mb-10">
            <H2 n={1} note={`Tahun buku ${fy.tahun}. Pemeriksaan ini hanya penanda; satu-satunya penghalang keras adalah neraca tidak seimbang.`}>Pemeriksaan sebelum menutup</H2>
            <ul className="space-y-1 text-sm">{checks.map((c) => <li key={c.text} className={`border-l-4 px-3 py-1 ${c.ok ? "border-ok" : "border-amber"}`}>{c.text}</li>)}</ul>
            <p className="mt-3 max-w-2xl text-sm text-muted">Tutup buku sebaiknya dilakukan segera setelah 31 Desember, sebelum mencatat transaksi Januari, karena transaksi tahun baru baru bisa dicatat setelah tahun buku dibuka. Setelah ditutup, tahun {fy.tahun} tidak dapat diubah.</p>
          </section>

          {err ? <p role="alert" className="mb-10 text-danger">{err}</p> : r && (
            <>
              <section className="mb-10">
                <H2 n={2} note="Pendapatan dihitung saat diterima. Jasa anggota yang sudah keluar tetap menjadi pendapatan koperasi.">Laba rugi dan pembagian SHU (pratinjau)</H2>
                <div className="grid gap-10 md:grid-cols-2">
                  <table className="w-full text-sm"><caption className="mb-1 text-left font-medium">Laba rugi</caption><tbody>
                    <Row label="Bagi hasil pinjaman" value={r.pendapatan.bagi_hasil_pinjaman} sub />
                    <Row label="Bagi hasil pelunasan pinjaman" value={r.pendapatan.bagi_hasil_pelunasan} sub />
                    <Row label="Bagi hasil rekening bank" value={r.pendapatan.bagi_hasil_bank} sub />
                    <Row label="Pendapatan lain" value={r.pendapatan.pendapatan_lain} sub />
                    <Row label="Jumlah pendapatan" value={r.total_pendapatan} />
                    <Row label="Jumlah pengeluaran" value={r.total_pengeluaran} />
                    <Row label="SHU (laba bersih)" value={r.shu_bersih} strong />
                  </tbody></table>
                  <table className="w-full text-sm"><caption className="mb-1 text-left font-medium">Pembagian SHU</caption><tbody>
                    <Row label="Dana cadangan (disertakan modal)" value={r.alokasi.cadangan} />
                    <Row label="Dana pengurus" value={r.alokasi.pengurus} />
                    <Row label={`  dibayarkan (dibulatkan)`} value={r.pengurus.dibayar} sub />
                    <Row label={`  sisa honor → dana sosial`} value={r.pengurus.sisa_honor} sub />
                    <Row label="Dana jasa anggota" value={r.alokasi.jasa_anggota} />
                    <Row label={`  berdasarkan modal`} value={r.dana_jasa.modal} sub />
                    <Row label={`  berdasarkan partisipasi jasa`} value={r.dana_jasa.partisipasi} sub />
                    <Row label="Dana sosial" value={r.alokasi.sosial} />
                    <Row label="Jasa bon (di luar SHU, dibagi rata)" value={r.jasa_bon} />
                    <Row label="SHU tunai ke anggota" value={r.total_diterima} />
                    <Row label="Pecahan masuk modal" value={r.total_pecahan} />
                  </tbody></table>
                </div>
              </section>

              <section className="mb-10">
                <H2 n={3} note={`${aktif.length} anggota aktif ikut dibagi. Hak dibulatkan ke bawah; pecahan menambah modal anggota.`}>SHU dan modal akhir per anggota</H2>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b-2 border-ink"><tr>{["Anggota", "Modal sebelum SHU", "Bagi hasil modal", "Bagi hasil jasa", "Bon", "Hak SHU", "Diterima", "Pecahan", "Disertakan", "Modal akhir"].map((h, i) => <th key={h} className={`py-2 pr-3 font-medium ${i ? "text-right" : ""}`}>{h}</th>)}</tr></thead>
                    <tbody>{aktif.map((a) => (
                      <tr key={a.member_id} className="border-b border-line">
                        <td className="py-1.5 pr-3 whitespace-nowrap">{a.nama}</td>
                        {[a.modal_sebelum_shu, a.bagi_modal, a.bagi_jasa, a.bagi_bon, a.hak, a.diterima, a.pecahan, a.cadangan, a.modal_akhir].map((v, i) => <td key={i} className="py-1.5 pr-3 text-right tabular-nums">{Number(v).toLocaleString("id-ID")}</td>)}
                      </tr>))}</tbody>
                    <tfoot><tr className="border-t-[3px] border-double border-ink font-medium"><td className="pt-2 pr-3">Jumlah</td>
                      {["modal_sebelum_shu", "bagi_modal", "bagi_jasa", "bagi_bon", "hak", "diterima", "pecahan", "cadangan", "modal_akhir"].map((k) => <td key={k} className="pt-2 pr-3 text-right tabular-nums">{aktif.reduce((s, a) => s + Number(a[k]), 0).toLocaleString("id-ID")}</td>)}</tr></tfoot>
                  </table>
                </div>
                {anggota.some((a) => a.is_keluar) && <p className="mt-2 text-sm text-muted">Anggota yang keluar tahun ini tidak ikut dibagi: {anggota.filter((a) => a.is_keluar).map((a) => a.nama).join(", ")}.</p>}
              </section>

              <section className="mb-10">
                <H2 n={4} note="Aktiva harus sama dengan Pasiva setelah SHU dialokasikan. Tutup buku ditolak bila tidak seimbang.">Neraca setelah tutup buku</H2>
                <div className="grid gap-10 md:grid-cols-2">
                  <table className="w-full text-sm"><caption className="mb-1 text-left font-medium">Aktiva</caption><tbody>
                    <Row label="Kas dan bank" value={r.neraca.kas} /><Row label="Piutang bon" value={r.neraca.piutang_bon} /><Row label="Piutang pinjaman (sisa pokok)" value={r.neraca.piutang_pinjaman} /><Row label="Jumlah aktiva" value={r.neraca.total_aktiva} strong />
                  </tbody></table>
                  <table className="w-full text-sm"><caption className="mb-1 text-left font-medium">Pasiva</caption><tbody>
                    <Row label="Modal anggota (modal akhir)" value={r.neraca.modal_anggota} /><Row label="Dana sosial" value={r.neraca.dana_sosial} /><Row label="Hutang SHU & honor belum dibayar" value={r.neraca.hutang_shu} />
                    {Number(r.neraca.selisih_saldo_awal) !== 0 && <Row label="Selisih saldo awal" value={r.neraca.selisih_saldo_awal} />}
                    <Row label="Jumlah pasiva" value={r.neraca.total_pasiva} strong />
                  </tbody></table>
                </div>
                <p role="status" className={`mt-4 border-l-4 px-4 py-2 text-sm ${r.seimbang ? "border-ok text-ok" : "border-danger text-danger"}`}>
                  {r.seimbang ? "Seimbang." : `Tidak seimbang: selisih ${Rp(Math.abs(Number(r.selisih)))}. Periksa rekonsiliasi kas, saldo awal, dan transaksi.`}
                </p>
              </section>

              {writer && (
                <section className="mb-12 max-w-xl">
                  <H2 n={5}>Tutup buku {fy.tahun}</H2>
                  <ActionForm action={tutupBuku} submitLabel={`Tutup buku ${fy.tahun}`} variant="danger" disabled={!r.seimbang}
                    confirmText={`Tutup buku ${fy.tahun}? Laporan dibekukan permanen, SHU dialokasikan, dan tahun ${fy.tahun + 1} dibuka.`}>
                    <input type="hidden" name="tahun" value={fy.tahun} />
                    <label className="label" htmlFor="tb-k">Ketik <b>{fy.tahun}</b> untuk konfirmasi</label>
                    <input id="tb-k" name="konfirmasi" autoComplete="off" inputMode="numeric" required className="input max-w-xs" />
                    <p className="mt-2 text-sm text-muted">Tindakan ini permanen. Koreksi sesudahnya dilakukan lewat transaksi penyesuaian di tahun berikutnya.</p>
                  </ActionForm>
                </section>
              )}
            </>
          )}
        </>
      )}

      <section className="mb-12">
        <H2 n={fy ? 6 : 1} note="SHU dan honor dikenakan ke kas saat dibayar, bukan saat tutup buku.">Pembayaran SHU dan honor pengurus</H2>
        {unpaid.length === 0 ? <p className="text-sm text-muted">Tidak ada hutang SHU.</p> : writer ? <BayarShuForm rows={unpaid} today={today} />
          : <table className="w-full max-w-2xl text-sm"><tbody>{unpaid.map((u) => <tr key={u.id} className="border-b border-line"><td className="py-1.5 pr-4">{u.label}</td><td className="py-1.5 pr-4">{u.tahun}</td><td className="py-1.5 text-right tabular-nums">{Rp(u.nominal)}</td></tr>)}</tbody></table>}
        {paid.length > 0 && (
          <div className="mt-6"><p className="mb-1 text-sm font-medium">Sudah dibayar (terbaru)</p>
            <table className="w-full max-w-2xl text-sm"><tbody>{paid.map((p) => (
              <tr key={p.id} className="border-b border-line"><td className="py-1.5 pr-4">{label(p)}</td><td className="py-1.5 pr-4">{p.tanggal_dibayar && formatTanggal(p.tanggal_dibayar)}</td><td className="py-1.5 pr-4 text-right tabular-nums">{Rp(p.nominal)}</td>
                <td className="py-1.5 text-right">{writer && <ActionForm action={batalkanBayarShu} submitLabel="Batalkan" variant="danger" confirmText="Batalkan pembayaran ini?"><input type="hidden" name="id" value={p.id} /></ActionForm>}</td></tr>))}</tbody></table></div>
        )}
      </section>

      <section>
        <H2 n={fy ? 7 : 2}>Tahun buku yang sudah ditutup</H2>
        {closed.length === 0 ? <p className="text-sm text-muted">Belum ada.</p> : (
          <ul className="max-w-xl text-sm">{closed.map((c) => (
            <li key={c.tahun} className="flex justify-between border-b border-line py-2"><Link href={`/tutup-buku/${c.tahun}`} className="font-medium underline-offset-4 hover:underline">Tahun {c.tahun}</Link><span className="tabular-nums">SHU {Rp(c.shu_bersih)}</span></li>))}</ul>
        )}
      </section>
    </>
  );
}
