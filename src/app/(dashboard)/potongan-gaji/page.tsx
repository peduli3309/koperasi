import { requireProfile } from "@/lib/auth/session";
import { canWriteTransactions } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";
import { formatRupiah, formatTanggal, NAMA_BULAN, todayJakarta } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { ActionForm } from "@/components/action-form";
import { batalkanPotongan } from "@/features/potongan/actions";
import { PotonganForm, type PotRow } from "./potongan-form";

type Batch = { id: string; tanggal: string; jumlah_anggota: number; total_dihitung: number; total_diterima: number | null; selisih: number | null; catatan: string | null };

export default async function PotonganGajiPage({ searchParams }: { searchParams: Promise<{ bulan?: string }> }) {
  const me = await requireProfile();
  const writer = canWriteTransactions(me.role);
  const supabase = await createClient();
  const { data: fy } = await supabase.from("fiscal_years").select("tahun,bulan_libur").eq("status", "terbuka").order("tahun", { ascending: false }).limit(1).maybeSingle();
  if (!fy) return (<><PageHeader title="Potongan gaji" /><p className="border-l-2 border-amber bg-white px-4 py-3 text-sm">Belum ada tahun buku terbuka. Kunci data awal di menu Saldo awal terlebih dahulu.</p></>);

  const tahun = Number(fy.tahun), libur: number | null = fy.bulan_libur;
  const today = todayJakarta();
  const sp = await searchParams;
  const bulan = Math.min(12, Math.max(1, Number(sp.bulan) || (Number(today.slice(0, 4)) === tahun ? Number(today.slice(5, 7)) : 1)));
  const lastDay = new Date(Date.UTC(tahun, bulan, 0)).toISOString().slice(0, 10);
  const defTanggal = today.slice(0, 7) === `${tahun}-${String(bulan).padStart(2, "0")}` ? today : lastDay;
  const isLibur = libur === bulan;

  const [prev, batches] = await Promise.all([
    supabase.rpc("rpc_preview_potongan", { p_tahun: tahun, p_bulan: bulan }),
    supabase.from("payroll_batches").select("id,tanggal,jumlah_anggota,total_dihitung,total_diterima,selisih,catatan").eq("tahun", tahun).eq("bulan", bulan).order("created_at", { ascending: false }),
  ]);
  const rows = (prev.data ?? []) as PotRow[];
  const done = (batches.data ?? []) as Batch[];

  return (
    <>
      <PageHeader title="Potongan gaji" description={`Simpanan wajib + angsuran pinjaman dalam satu transaksi · tahun buku ${tahun}`} />
      <form className="mb-5 flex items-end gap-2" role="search">
        <div><label className="label" htmlFor="bln">Bulan</label>
          <select id="bln" name="bulan" defaultValue={bulan} className="input w-auto">
            {NAMA_BULAN.map((n, i) => <option key={n} value={i + 1}>{n}{libur === i + 1 ? " (libur)" : ""}</option>)}
          </select></div>
        <button className="btn-quiet">Tampilkan</button>
      </form>

      {isLibur && <p className="mb-4 border-l-2 border-amber bg-white px-4 py-2 text-sm">{NAMA_BULAN[bulan - 1]} adalah bulan libur: tidak ada potongan.</p>}
      {prev.error && <p role="alert" className="mb-4 text-danger">{prev.error.message}</p>}

      {rows.length === 0 && !isLibur ? <p className="text-sm text-muted">Belum ada anggota aktif.</p>
        : <PotonganForm rows={rows} tahun={tahun} bulan={bulan} tanggal={defTanggal} libur={isLibur} editable={writer} />}

      {done.length > 0 && (
        <section className="mt-12">
          <h2 className="font-display mb-3 border-b border-line pb-2 text-lg font-semibold">Sudah dicatat bulan ini</h2>
          <ul className="text-sm">
            {done.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-line py-2">
                <div>
                  <p>{formatTanggal(b.tanggal)} · {b.jumlah_anggota} anggota · <b className="tabular-nums">{formatRupiah(b.total_dihitung)}</b></p>
                  <p className="text-muted">{b.total_diterima != null ? `Diterima ${formatRupiah(b.total_diterima)}${Number(b.selisih) !== 0 ? `, selisih ${formatRupiah(Number(b.selisih))}` : ", cocok"}` : "Tanpa pencocokan"}{b.catatan ? ` · ${b.catatan}` : ""}</p>
                </div>
                {writer && <ActionForm action={batalkanPotongan} submitLabel="Batalkan" variant="danger" confirmText="Batalkan potongan gaji ini? Semua setoran dan angsuran di dalamnya akan dihapus."><input type="hidden" name="id" value={b.id} /></ActionForm>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
