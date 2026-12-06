import Link from "next/link";
import { notFound } from "next/navigation";
import { requireProfile } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { formatRupiah, formatTanggal } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { PrintButton } from "@/components/print-button";

/* eslint-disable @typescript-eslint/no-explicit-any */
const Rp = (n: unknown) => formatRupiah(Number(n ?? 0));
const Row = ({ label, value, strong, sub }: { label: string; value: unknown; strong?: boolean; sub?: boolean }) => (
  <tr className={strong ? "border-t-[3px] border-double border-ink font-medium" : "border-b border-line"}>
    <td className={`py-1.5 pr-4 ${sub ? "pl-4 text-muted" : ""}`}>{label}</td><td className="py-1.5 text-right tabular-nums">{Rp(value)}</td></tr>
);
const Sec = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="mb-10"><h2 className="font-display mb-3 border-b border-line pb-2 text-lg font-semibold">{title}</h2>{children}</section>
);

export default async function HasilTutupBukuPage({ params }: { params: Promise<{ tahun: string }> }) {
  await requireProfile();
  const { tahun } = await params;
  const supabase = await createClient();
  const [snapRes, memRes, fyRes] = await Promise.all([
    supabase.from("closing_snapshots").select("*").eq("tahun", Number(tahun)).maybeSingle(),
    supabase.from("closing_member_snapshots").select("nip,nama,is_keluar,modal,shu,modal_akhir").eq("tahun", Number(tahun)).order("nama"),
    supabase.from("fiscal_years").select("ditutup_pada").eq("tahun", Number(tahun)).maybeSingle(),
  ]);
  if (!snapRes.data) notFound();
  const s: any = snapRes.data, members: any[] = memRes.data ?? [];
  const lr = s.rugi_laba, shu = s.shu, pm = s.perubahan_modal, n = s.neraca;
  const kop = s.settings?.koperasi, pengurus: any[] = s.settings?.pengurus ?? [];

  return (
    <>
      <PageHeader title={`Hasil tutup buku ${tahun}`} description={`${kop?.nama ?? ""} · ditutup ${fyRes.data?.ditutup_pada ? formatTanggal(fyRes.data.ditutup_pada) : ""}. Laporan ini dibekukan dan tidak dapat diubah.`}
        action={<div className="flex gap-2 print:hidden"><PrintButton /><Link href="/tutup-buku" className="btn-quiet">Kembali</Link></div>} />

      <Sec title="Laporan rugi laba">
        <table className="w-full max-w-xl text-sm"><tbody>
          <Row label="Bagi hasil pinjaman" value={lr.pendapatan.bagi_hasil_pinjaman} sub /><Row label="Bagi hasil pelunasan pinjaman" value={lr.pendapatan.bagi_hasil_pelunasan} sub />
          <Row label="Bagi hasil rekening bank" value={lr.pendapatan.bagi_hasil_bank} sub /><Row label="Pendapatan lain" value={lr.pendapatan.pendapatan_lain} sub />
          <Row label="Jumlah pendapatan" value={lr.total_pendapatan} />
          {lr.pengeluaran.map((p: any) => <Row key={p.kategori} label={p.kategori} value={p.total} sub />)}
          <Row label="Jumlah pengeluaran" value={lr.total_pengeluaran} />
          <Row label="Laba bersih / SHU" value={lr.shu_bersih} strong />
        </tbody></table>
        <p className="mt-2 text-sm text-muted">Jasa bon {Rp(lr.jasa_bon_di_luar_shu)} dibagi rata di luar SHU.</p>
      </Sec>

      <Sec title="Penghitungan bagi hasil sesuai ART">
        <table className="w-full max-w-xl text-sm"><tbody>
          <Row label="Dana cadangan (disertakan untuk modal)" value={shu.alokasi.cadangan} /><Row label="Dana pengurus" value={shu.alokasi.pengurus} />
          <Row label="dibayarkan" value={shu.pengurus.dibayar} sub /><Row label="sisa honor → dana sosial" value={shu.pengurus.sisa_honor} sub />
          <Row label="Dana jasa anggota" value={shu.alokasi.jasa_anggota} /><Row label="atas dasar simpanan (modal)" value={shu.dana_jasa.modal} sub />
          <Row label="atas dasar partisipasi jasa" value={shu.dana_jasa.partisipasi} sub /><Row label="Dana sosial" value={shu.alokasi.sosial} />
          <Row label="Jasa bon (dibagi rata)" value={shu.dana_jasa.bon} /><Row label={`Dibayar tunai ke ${shu.jumlah_anggota_aktif} anggota (kelipatan ${Rp(shu.pembulatan_kelipatan)})`} value={shu.total_diterima} />
          <Row label="Pecahan disertakan ke modal" value={shu.total_pecahan} />
        </tbody></table>
      </Sec>

      <Sec title="Laporan perubahan modal">
        <table className="w-full max-w-xl text-sm"><tbody>
          <Row label="Modal awal" value={pm.modal_awal} />
          <Row label="SHU disertakan" value={pm.shu_disertakan} sub /><Row label="Pecahan SHU disertakan" value={pm.pecahan} sub />
          <Row label="Simpanan pokok (anggota baru)" value={pm.simpanan_pokok} sub /><Row label="Simpanan wajib" value={pm.simpanan_wajib} sub />
          <Row label="Simpanan sukarela" value={pm.simpanan_sukarela} sub /><Row label="Tambahan modal" value={pm.tambahan_modal} sub />
          <Row label="Pengambilan modal" value={pm.pengambilan_modal} sub /><Row label="Modal anggota keluar" value={pm.modal_dikembalikan} sub />
          <Row label="Modal akhir (anggota aktif)" value={pm.modal_akhir} strong />
        </tbody></table>
        {pm.anggota_baru?.length > 0 && <p className="mt-2 text-sm text-muted">Anggota baru: {pm.anggota_baru.map((a: any) => `${a.nama} (${Rp(a.nominal)})`).join("; ")}.</p>}
        {pm.anggota_keluar?.length > 0 && <p className="mt-1 text-sm text-muted">Anggota keluar: {pm.anggota_keluar.map((a: any) => `${a.nama} (${Rp(a.nominal)})`).join("; ")}.</p>}
      </Sec>

      <Sec title="Neraca per 31 Desember">
        <div className="grid gap-10 md:grid-cols-2">
          <table className="w-full text-sm"><caption className="mb-1 text-left font-medium">Aktiva</caption><tbody>
            <Row label="Kas dan bank" value={n.kas} /><Row label="Piutang bon" value={n.piutang_bon} /><Row label="Piutang pinjaman" value={n.piutang_pinjaman} /><Row label="Jumlah aktiva" value={n.total_aktiva} strong /></tbody></table>
          <table className="w-full text-sm"><caption className="mb-1 text-left font-medium">Pasiva</caption><tbody>
            <Row label="Modal anggota" value={n.modal_anggota} /><Row label="Dana sosial" value={n.dana_sosial} /><Row label="Hutang SHU & honor" value={n.hutang_shu} />
            {Number(n.selisih_saldo_awal) !== 0 && <Row label="Selisih saldo awal" value={n.selisih_saldo_awal} />}<Row label="Jumlah pasiva" value={n.total_pasiva} strong /></tbody></table>
        </div>
      </Sec>

      <Sec title="Rekap per anggota">
        <div className="overflow-x-auto"><table className="w-full text-left text-xs">
          <thead className="border-b-2 border-ink"><tr><th className="py-2 pr-3 font-medium">Anggota</th><th className="py-2 pr-3 text-right font-medium">Modal sebelum SHU</th><th className="py-2 pr-3 text-right font-medium">Hak SHU</th><th className="py-2 pr-3 text-right font-medium">Diterima</th><th className="py-2 pr-3 text-right font-medium">Pecahan</th><th className="py-2 text-right font-medium">Modal akhir</th></tr></thead>
          <tbody>{members.map((m) => (
            <tr key={m.nip} className="border-b border-line"><td className="py-1.5 pr-3 whitespace-nowrap">{m.nama}{m.is_keluar && <span className="ml-2 text-muted">(keluar)</span>}</td>
              {[m.modal.modal_sebelum_shu, m.shu.hak_total, m.shu.diterima, m.shu.pecahan, m.modal_akhir].map((v: unknown, i: number) => <td key={i} className="py-1.5 pr-3 text-right tabular-nums last:pr-0">{Number(v).toLocaleString("id-ID")}</td>)}</tr>))}</tbody></table></div>
      </Sec>

      <section className="text-sm text-muted print:text-ink">
        <p className="mb-1 font-medium text-ink">Pengurus</p>
        <ul>{pengurus.map((p) => <li key={p.jabatan}><span className="capitalize">{p.jabatan}</span>: {p.nama}</li>)}</ul>
        <p className="mt-4 print:hidden">PDF LPJ lengkap (dengan lampiran dan tanda tangan) menyusul di Bagian 6B.</p>
      </section>
    </>
  );
}
