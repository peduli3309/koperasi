import Link from "next/link";
import { notFound } from "next/navigation";
import { requireProfile } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { formatRupiah, formatTanggal } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { PrintButton } from "@/components/print-button";

/* eslint-disable @typescript-eslint/no-explicit-any */
const Rp = (n: unknown) => formatRupiah(Number(n ?? 0));
const H2 = ({ children }: { children: React.ReactNode }) => <h2 className="font-display mb-3 border-b border-line pb-2 text-lg font-semibold">{children}</h2>;
const KV = ({ k, v, strong, sub }: { k: string; v: unknown; strong?: boolean; sub?: boolean }) => (
  <tr className={strong ? "border-t-[3px] border-double border-ink font-medium" : "border-b border-line"}><td className={`py-1.5 pr-4 ${sub ? "pl-4 text-muted" : ""}`}>{k}</td><td className="py-1.5 text-right tabular-nums">{Rp(v)}</td></tr>
);

export default async function SnapshotPage({ params }: { params: Promise<{ tahun: string }> }) {
  await requireProfile();
  const { tahun } = await params;
  const supabase = await createClient();
  const [snapRes, memRes] = await Promise.all([
    supabase.from("closing_snapshots").select("*").eq("tahun", Number(tahun)).maybeSingle(),
    supabase.from("closing_member_snapshots").select("nama,is_keluar,modal,shu,modal_akhir").eq("tahun", Number(tahun)).order("nama"),
  ]);
  const s: any = snapRes.data;
  if (!s) notFound();
  const mem = (memRes.data ?? []) as any[];
  const rl = s.rugi_laba, sh = s.shu, pm = s.perubahan_modal, n = s.neraca;
  const peng: any[] = rl.pengeluaran ?? [];

  return (
    <>
      <PageHeader title={`Laporan tutup buku ${tahun}`} description={`Dibekukan ${formatTanggal(s.created_at)}. Data ini permanen.`}
        action={<div className="flex gap-2 print:hidden"><Link href="/laporan" className="btn-quiet">Kembali</Link><PrintButton /><a href={`/api/lpj/${tahun}/pdf`} className="btn-primary">Unduh PDF LPJ</a></div>} />

      <div className="grid gap-10 md:grid-cols-2">
        <section><H2>Laporan rugi laba</H2><table className="w-full text-sm"><tbody>
          <KV k="Bagi hasil pinjaman" v={rl.pendapatan.bagi_hasil_pinjaman} /><KV k="Bagi hasil pelunasan pinjaman" v={rl.pendapatan.bagi_hasil_pelunasan} />
          <KV k="Bagi hasil rekening bank" v={rl.pendapatan.bagi_hasil_bank} /><KV k="Pendapatan lain" v={rl.pendapatan.pendapatan_lain} />
          <KV k="Jumlah pendapatan" v={rl.total_pendapatan} strong />
          {peng.map((p) => <KV key={p.kategori} k={p.kategori} v={p.total} sub />)}
          <KV k="Jumlah pengeluaran" v={rl.total_pengeluaran} strong />
          <KV k="SHU / laba bersih" v={rl.shu_bersih} strong />
        </tbody></table></section>

        <section><H2>Pembagian SHU sesuai ART</H2><table className="w-full text-sm"><tbody>
          <KV k="SHU" v={sh.shu_bersih} />
          <KV k="Dana cadangan (disertakan modal)" v={sh.alokasi.cadangan} sub /><KV k="Dana pengurus" v={sh.alokasi.pengurus} sub />
          <KV k="Dana jasa anggota" v={sh.alokasi.jasa_anggota} sub /><KV k="Dana sosial" v={sh.alokasi.sosial} sub />
          <KV k="Jasa anggota: atas dasar simpanan pokok & wajib" v={sh.dana_jasa.modal} sub /><KV k="Jasa anggota: atas dasar partisipasi jasa" v={sh.dana_jasa.partisipasi} sub />
          <KV k="Jasa bon dibagi rata" v={sh.dana_jasa.bon} sub />
          <KV k="Dana pengurus dibayar" v={sh.pengurus.dibayar} sub /><KV k="Sisa honor → dana sosial" v={sh.pengurus.sisa_honor} sub />
          <KV k={`Dibagikan tunai (kelipatan Rp${Number(sh.pembulatan_kelipatan).toLocaleString("id-ID")})`} v={sh.total_diterima} strong />
          <KV k="Pecahan disertakan ke modal" v={sh.total_pecahan} />
        </tbody></table></section>

        <section><H2>Perubahan modal</H2><table className="w-full text-sm"><tbody>
          <KV k="Modal awal" v={pm.modal_awal} />
          <KV k="Sisa hasil usaha disertakan" v={pm.shu_disertakan} sub /><KV k="Pecahan SHU disertakan" v={pm.pecahan} sub />
          <KV k="Simpanan pokok anggota baru" v={pm.simpanan_pokok} sub /><KV k="Simpanan wajib" v={pm.simpanan_wajib} sub />
          <KV k="Simpanan sukarela" v={pm.simpanan_sukarela} sub /><KV k="Tambahan modal" v={pm.tambahan_modal} sub />
          <KV k="Pengambilan modal" v={pm.pengambilan_modal} sub /><KV k="Modal anggota keluar" v={pm.modal_dikembalikan} sub />
          <KV k="Modal akhir" v={pm.modal_akhir} strong />
        </tbody></table></section>

        <section><H2>Neraca per 31 Desember {tahun}</H2><table className="w-full text-sm"><tbody>
          <KV k="Kas dan bank" v={n.kas} /><KV k="Piutang bon" v={n.piutang_bon} /><KV k="Piutang pinjaman" v={n.piutang_pinjaman} /><KV k="Jumlah aktiva" v={n.total_aktiva} strong />
          <KV k="Modal anggota" v={n.modal_anggota} /><KV k="Dana sosial" v={n.dana_sosial} /><KV k="Hutang SHU & honor" v={n.hutang_shu} />
          {Number(n.selisih_saldo_awal) !== 0 && <KV k="Selisih saldo awal" v={n.selisih_saldo_awal} />}
          <KV k="Jumlah pasiva" v={n.total_pasiva} strong />
        </tbody></table></section>
      </div>

      <section className="mt-12"><H2>Modal dan SHU per anggota</H2>
        <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-xs">
          <thead className="border-b-2 border-ink"><tr>{["Anggota", "Modal sebelum SHU", "Hak SHU", "Diterima tunai", "Pecahan", "Modal akhir"].map((h, i) => <th key={h} className={`py-2 pr-3 font-medium ${i ? "text-right" : ""}`}>{h}</th>)}</tr></thead>
          <tbody>{mem.map((m, i) => (
            <tr key={i} className="border-b border-line"><td className="py-1.5 pr-3">{m.nama}{m.is_keluar && <span className="ml-2 text-muted">(keluar)</span>}</td>
              {[m.modal.modal_sebelum_shu, m.shu.hak_total, m.shu.diterima, m.shu.pecahan, m.modal_akhir].map((v, j) => <td key={j} className="py-1.5 pr-3 text-right tabular-nums">{Number(v).toLocaleString("id-ID")}</td>)}</tr>))}</tbody>
        </table></div>
        <p className="mt-3 text-sm text-muted print:hidden">PDF LPJ memuat laporan pengurus, rugi laba, perubahan modal, neraca, pembagian SHU, dana sosial, dan Lampiran 1–5 dengan tanda tangan pengurus.</p>
      </section>
    </>
  );
}
