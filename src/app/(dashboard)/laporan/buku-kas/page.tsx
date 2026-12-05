import { requireProfile } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { formatRupiah, formatTanggal, NAMA_BULAN, todayJakarta } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { PrintButton } from "@/components/print-button";

type Line = { tanggal: string; uraian: string; masuk: number; keluar: number; kelompok: string };

export default async function BukuKasPage({ searchParams }: { searchParams: Promise<{ tahun?: string; bulan?: string }> }) {
  await requireProfile();
  const supabase = await createClient();
  const today = todayJakarta();
  const sp = await searchParams;
  const { data: years } = await supabase.from("fiscal_years").select("tahun").order("tahun", { ascending: false });
  const list = ((years ?? []) as { tahun: number }[]).map((y) => Number(y.tahun));
  if (list.length === 0) return (<><PageHeader title="Buku kas harian" /><p className="border-l-2 border-amber bg-white px-4 py-3 text-sm">Belum ada tahun buku.</p></>);

  const tahun = list.includes(Number(sp.tahun)) ? Number(sp.tahun) : list[0];
  const bulan = Math.min(12, Math.max(1, Number(sp.bulan) || (Number(today.slice(0, 4)) === tahun ? Number(today.slice(5, 7)) : 1)));
  const { data, error } = await supabase.rpc("rpc_buku_kas", { p_tahun: tahun, p_bulan: bulan });
  const r = data as { ada: boolean; saldo_awal: number; saldo_ledger_akhir: number; baris: Line[] } | null;

  let saldo = Number(r?.saldo_awal ?? 0);
  const rows = (r?.baris ?? []).map((b) => { saldo += Number(b.masuk) - Number(b.keluar); return { ...b, saldo }; });
  const totMasuk = rows.reduce((a, b) => a + Number(b.masuk), 0), totKeluar = rows.reduce((a, b) => a + Number(b.keluar), 0);
  const cocok = r ? Math.round(saldo) === Math.round(Number(r.saldo_ledger_akhir)) : true;

  return (
    <>
      <PageHeader title={`Buku kas harian · ${NAMA_BULAN[bulan - 1]} ${tahun}`} description="Satu kas: tunai dan bank." action={<PrintButton />} />
      <form className="mb-5 flex flex-wrap items-end gap-2 print:hidden" role="search">
        <div><label className="label" htmlFor="th">Tahun</label><select id="th" name="tahun" defaultValue={tahun} className="input w-auto">{list.map((y) => <option key={y} value={y}>{y}</option>)}</select></div>
        <div><label className="label" htmlFor="bl">Bulan</label><select id="bl" name="bulan" defaultValue={bulan} className="input w-auto">{NAMA_BULAN.map((n, i) => <option key={n} value={i + 1}>{n}</option>)}</select></div>
        <button className="btn-quiet">Tampilkan</button>
      </form>
      {error && <p role="alert" className="text-danger">{error.message}</p>}
      {!cocok && <p role="alert" className="mb-4 border-l-4 border-danger px-3 py-2 text-sm text-danger">Peringatan: jumlah baris buku kas tidak sama dengan saldo ledger. Laporkan ke pengembang sebelum dipakai.</p>}

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b-2 border-ink"><tr>
            <th className="py-2 pr-4 font-medium">Tanggal</th><th className="py-2 pr-4 font-medium">Uraian</th>
            <th className="py-2 pr-4 text-right font-medium">Masuk</th><th className="py-2 pr-4 text-right font-medium">Keluar</th><th className="py-2 text-right font-medium">Saldo</th>
          </tr></thead>
          <tbody>
            <tr className="border-b border-line bg-white"><td className="py-1.5 pr-4" /><td className="py-1.5 pr-4 font-medium">Saldo awal</td><td /><td /><td className="py-1.5 text-right font-medium tabular-nums">{formatRupiah(r?.saldo_awal ?? 0)}</td></tr>
            {rows.map((b, i) => (
              <tr key={i} className="border-b border-line">
                <td className="py-1.5 pr-4 whitespace-nowrap">{formatTanggal(b.tanggal)}</td>
                <td className={`py-1.5 pr-4 ${b.kelompok === "potongan_gaji" ? "font-medium" : ""}`}>{b.uraian}</td>
                <td className="py-1.5 pr-4 text-right tabular-nums">{Number(b.masuk) > 0 ? formatRupiah(b.masuk) : ""}</td>
                <td className="py-1.5 pr-4 text-right tabular-nums">{Number(b.keluar) > 0 ? formatRupiah(b.keluar) : ""}</td>
                <td className="py-1.5 text-right tabular-nums">{formatRupiah(b.saldo)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot><tr className="border-t-[3px] border-double border-ink font-medium">
            <td /><td className="pt-2">Jumlah / saldo akhir</td>
            <td className="pt-2 pr-4 text-right tabular-nums">{formatRupiah(totMasuk)}</td><td className="pt-2 pr-4 text-right tabular-nums">{formatRupiah(totKeluar)}</td><td className="pt-2 text-right tabular-nums">{formatRupiah(saldo)}</td>
          </tr></tfoot>
        </table>
      </div>
      {rows.length === 0 && <p className="mt-4 text-sm text-muted">Tidak ada transaksi pada bulan ini.</p>}
    </>
  );
}
