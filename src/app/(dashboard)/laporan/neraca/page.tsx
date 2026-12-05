import { requireProfile } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { formatRupiah, formatTanggal, todayJakarta } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { PrintButton } from "@/components/print-button";

/* eslint-disable @typescript-eslint/no-explicit-any */
const Row = ({ label, value, sub, strong }: { label: string; value: unknown; sub?: boolean; strong?: boolean }) => (
  <tr className={strong ? "border-t-[3px] border-double border-ink font-medium" : "border-b border-line"}>
    <td className={`py-1.5 pr-4 ${sub ? "pl-4 text-muted" : ""}`}>{label}</td><td className="py-1.5 text-right tabular-nums">{formatRupiah(Number(value ?? 0))}</td>
  </tr>
);

export default async function NeracaPage() {
  await requireProfile();
  const { data, error } = await (await createClient()).rpc("rpc_ringkasan", {});
  const r: any = data;
  if (error || !r?.ada_tahun_buku) return (<><PageHeader title="Neraca" /><p className="text-sm text-muted">{error?.message ?? "Belum ada tahun buku terbuka."}</p></>);
  const n = r.neraca, a = n.aktiva, p = n.pasiva;
  const seimbang = Number(n.selisih) === 0;

  return (
    <>
      <PageHeader title={`Neraca per ${formatTanggal(todayJakarta())}`} description={`Tahun buku ${r.tahun}`} action={<PrintButton />} />
      <div className="grid gap-10 md:grid-cols-2">
        <table className="w-full text-sm"><caption className="mb-1 text-left font-medium">Aktiva</caption><tbody>
          <Row label="Kas dan bank" value={a.kas} />
          <Row label="Kas bebas (kas − dana sosial − hutang SHU)" value={n.kas_bebas} sub />
          <Row label="Piutang bon (sisa)" value={a.piutang_bon} />
          <Row label="Piutang pinjaman (sisa pokok)" value={a.piutang_pinjaman} />
          <Row label="Jumlah aktiva" value={a.total} strong />
        </tbody></table>
        <table className="w-full text-sm"><caption className="mb-1 text-left font-medium">Pasiva</caption><tbody>
          <Row label="Modal awal tahun" value={p.modal_awal} sub />
          <Row label="Setoran simpanan tahun ini" value={p.setoran_tahun_ini} sub />
          <Row label="Pengambilan / modal keluar" value={p.pengurangan_tahun_ini} sub />
          <Row label="Modal anggota" value={p.modal_anggota} />
          <Row label="Dana sosial" value={p.dana_sosial} />
          <Row label="Hutang SHU belum dibayar" value={p.hutang_shu} />
          <Row label="Laba berjalan (belum dibagi)" value={p.laba_berjalan} />
          <Row label="Jasa bon (di luar SHU)" value={p.jasa_bon_belum_dibagi} />
          {Number(p.selisih_saldo_awal) !== 0 && <Row label="Selisih saldo awal (belum teridentifikasi)" value={p.selisih_saldo_awal} />}
          <Row label="Jumlah pasiva" value={p.total} strong />
        </tbody></table>
      </div>
      <p role="status" className={`mt-6 border-l-4 px-4 py-2 text-sm ${seimbang ? "border-ok text-ok" : "border-danger text-danger"}`}>
        {seimbang ? "Seimbang: Aktiva sama dengan Pasiva." : `Tidak seimbang: selisih ${formatRupiah(Math.abs(Number(n.selisih)))}.`}
      </p>
      <section className="mt-8 max-w-3xl text-sm text-muted">
        <h2 className="mb-1 font-medium text-ink">Catatan</h2>
        <ol className="list-decimal space-y-1 pl-5">
          <li>Kas hanya satu (tunai + bank). Dana sosial dan SHU yang belum dibayar adalah kewajiban di dalam kas; <b>kas bebas</b> adalah kas yang benar-benar milik operasional koperasi.</li>
          <li>Piutang pinjaman hanya sisa pokok; jasa yang belum jatuh tempo belum diakui sebagai pendapatan.</li>
          <li>Tagihan setoran anggota baru yang belum dibayar ({formatRupiah(Number(r.tagihan_anggota.total))}, {r.tagihan_anggota.jumlah_anggota} anggota) bukan bagian Aktiva maupun Modal sampai dibayar.</li>
          <li>Laba berjalan dibagi menjadi cadangan, dana pengurus, jasa anggota, dan dana sosial saat Tutup Buku. Setelah itu SHU yang belum dibayar tampil sebagai hutang SHU.</li>
        </ol>
      </section>
    </>
  );
}
