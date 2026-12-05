import { requireProfile } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { formatRupiah, NAMA_BULAN, todayJakarta } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { PrintButton } from "@/components/print-button";

type L = { sumber: string; tanggal: string; masuk: number; keluar: number };
const MASUK: [string, string][] = [["simpanan", "Setoran simpanan"], ["angsuran_pinjaman", "Angsuran, pelunasan & pinalti"], ["pembayaran_bon", "Pembayaran bon"], ["pendapatan_lain", "Bagi hasil bank & pendapatan lain"]];
const KELUAR: [string, string][] = [["pencairan_pinjaman", "Pencairan pinjaman"], ["pencairan_bon", "Pencairan bon"], ["simpanan", "Pengambilan / pengembalian modal"], ["pengeluaran", "Pengeluaran operasional"], ["santunan_sosial", "Santunan dana sosial"], ["pembayaran_shu", "Pembayaran SHU & honor"]];

export default async function ArusKasPage({ searchParams }: { searchParams: Promise<{ tahun?: string }> }) {
  await requireProfile();
  const supabase = await createClient();
  const { data: years } = await supabase.from("fiscal_years").select("tahun,kas_awal").order("tahun", { ascending: false });
  const fy = (years ?? []) as { tahun: number; kas_awal: number }[];
  if (fy.length === 0) return (<><PageHeader title="Arus kas bulanan" /><p className="border-l-2 border-amber bg-white px-4 py-3 text-sm">Belum ada tahun buku.</p></>);
  const sp = await searchParams;
  const cur = fy.find((y) => Number(y.tahun) === Number(sp.tahun)) ?? fy[0];
  const tahun = Number(cur.tahun);
  const { data } = await supabase.from("v_kas_ledger").select("sumber,tanggal,masuk,keluar").eq("tahun", tahun).limit(20000);
  const lines = (data ?? []) as L[];

  const cell = (sumber: string, dir: "masuk" | "keluar", m: number | null) =>
    lines.filter((l) => l.sumber === sumber && (m === null || Number(l.tanggal.slice(5, 7)) === m)).reduce((a, l) => a + Number(l[dir]), 0);
  const sum = (rows: [string, string][], dir: "masuk" | "keluar", m: number | null) => rows.reduce((a, [s]) => a + cell(s, dir, m), 0);
  const months = Array.from({ length: 12 }, (_, i) => i + 1);

  const Block = ({ title, rows, dir }: { title: string; rows: [string, string][]; dir: "masuk" | "keluar" }) => (
    <>
      <tr className="bg-white"><td colSpan={14} className="py-2 pr-2 font-medium">{title}</td></tr>
      {rows.map(([s, label]) => (
        <tr key={title + s} className="border-b border-line">
          <td className="sticky left-0 bg-paper py-1.5 pr-3 whitespace-nowrap">{label}</td>
          {months.map((m) => <td key={m} className="px-2 py-1.5 text-right tabular-nums">{cell(s, dir, m) ? formatRupiah(cell(s, dir, m)).replace("Rp", "").trim() : ""}</td>)}
          <td className="px-2 py-1.5 text-right font-medium tabular-nums">{formatRupiah(cell(s, dir, null)).replace("Rp", "").trim()}</td>
        </tr>
      ))}
      <tr className="border-b-2 border-ink font-medium">
        <td className="sticky left-0 bg-paper py-1.5 pr-3">Jumlah {title.toLowerCase()}</td>
        {months.map((m) => <td key={m} className="px-2 py-1.5 text-right tabular-nums">{formatRupiah(sum(rows, dir, m)).replace("Rp", "").trim()}</td>)}
        <td className="px-2 py-1.5 text-right tabular-nums">{formatRupiah(sum(rows, dir, null)).replace("Rp", "").trim()}</td>
      </tr>
    </>
  );

  let run = Number(cur.kas_awal);
  const saldoAkhir = months.map((m) => { run += sum(MASUK, "masuk", m) - sum(KELUAR, "keluar", m); return run; });

  return (
    <>
      <PageHeader title={`Arus kas bulanan · ${tahun}`} description="Dalam rupiah. Kas awal + masuk − keluar = kas akhir." action={<PrintButton />} />
      <form className="mb-5 flex items-end gap-2 print:hidden" role="search">
        <div><label className="label" htmlFor="th">Tahun</label><select id="th" name="tahun" defaultValue={tahun} className="input w-auto">{fy.map((y) => <option key={y.tahun} value={y.tahun}>{y.tahun}</option>)}</select></div>
        <button className="btn-quiet">Tampilkan</button>
      </form>
      <div className="overflow-x-auto">
        <table className="min-w-[1100px] w-full text-left text-xs">
          <thead className="border-b-2 border-ink"><tr><th className="sticky left-0 bg-paper py-2 pr-3 font-medium">Uraian</th>{months.map((m) => <th key={m} className="px-2 py-2 text-right font-medium">{NAMA_BULAN[m - 1].slice(0, 3)}</th>)}<th className="px-2 py-2 text-right font-medium">Total</th></tr></thead>
          <tbody>
            <Block title="Kas masuk" rows={MASUK} dir="masuk" />
            <Block title="Kas keluar" rows={KELUAR} dir="keluar" />
            <tr className="border-t-[3px] border-double border-ink font-medium">
              <td className="sticky left-0 bg-paper py-2 pr-3">Kas akhir bulan</td>
              {saldoAkhir.map((v, i) => <td key={i} className="px-2 py-2 text-right tabular-nums">{formatRupiah(v).replace("Rp", "").trim()}</td>)}
              <td className="px-2 py-2 text-right tabular-nums">{formatRupiah(run).replace("Rp", "").trim()}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-sm text-muted">Kas awal tahun {formatRupiah(cur.kas_awal)}. Per {todayJakarta()}; bulan yang belum berjalan bernilai nol.</p>
    </>
  );
}
