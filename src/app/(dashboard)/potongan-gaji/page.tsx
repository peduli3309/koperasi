import { requireProfile } from "@/lib/auth/session";
import { canWriteTransactions } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";
import { NAMA_BULAN, todayJakarta } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { PotonganForm, type PotRow } from "./potongan-form";
import { PotonganBatchesList, type BatchRow } from "@/features/potongan/potongan-batches-list";

export default async function PotonganGajiPage({
  searchParams,
}: {
  searchParams: Promise<{ bulan?: string }>;
}) {
  const me = await requireProfile();
  const writer = canWriteTransactions(me.role);
  const supabase = await createClient();

  const { data: fy } = await supabase
    .from("fiscal_years")
    .select("tahun,bulan_libur")
    .eq("status", "terbuka")
    .order("tahun", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!fy) {
    return (
      <>
        <PageHeader title="Potongan gaji" />
        <p className="border-l-2 border-amber bg-white px-4 py-3 text-sm">
          Belum ada tahun buku terbuka. Kunci data awal di menu Saldo awal terlebih dahulu.
        </p>
      </>
    );
  }

  const tahun = Number(fy.tahun);
  const libur: number | null = fy.bulan_libur;
  const today = todayJakarta();
  const sp = await searchParams;
  const bulan = Math.min(
    12,
    Math.max(
      1,
      Number(sp.bulan) ||
        (Number(today.slice(0, 4)) === tahun ? Number(today.slice(5, 7)) : 1)
    )
  );
  const lastDay = new Date(Date.UTC(tahun, bulan, 0)).toISOString().slice(0, 10);
  const defTanggal =
    today.slice(0, 7) === `${tahun}-${String(bulan).padStart(2, "0")}` ? today : lastDay;
  const isLibur = libur === bulan;

  const [prev, batches] = await Promise.all([
    supabase.rpc("rpc_preview_potongan", { p_tahun: tahun, p_bulan: bulan }),
    supabase
      .from("payroll_batches")
      .select("id,tahun,bulan,tanggal,jumlah_anggota,total_dihitung,total_diterima,selisih,catatan")
      .eq("tahun", tahun)
      .eq("bulan", bulan)
      .order("created_at", { ascending: false }),
  ]);

  const rows = (prev.data ?? []) as PotRow[];
  const done = (batches.data ?? []) as BatchRow[];

  return (
    <>
      <div className="no-print">
        <PageHeader
          title="Potongan gaji"
          description={`Simpanan wajib + angsuran pinjaman dalam satu transaksi · tahun buku ${tahun}`}
        />

        <form className="mb-5 flex items-end gap-2" role="search">
          <div>
            <label className="label" htmlFor="bln">
              Bulan
            </label>
            <select id="bln" name="bulan" defaultValue={bulan} className="input w-auto">
              {NAMA_BULAN.map((n, i) => (
                <option key={n} value={i + 1}>
                  {n}
                  {libur === i + 1 ? " (libur)" : ""}
                </option>
              ))}
            </select>
          </div>
          <button className="btn-quiet">Tampilkan</button>
        </form>

        {isLibur && (
          <p className="mb-4 border-l-2 border-amber bg-white px-4 py-2 text-sm">
            {NAMA_BULAN[bulan - 1]} adalah bulan libur: tidak ada potongan.
          </p>
        )}

        {prev.error && (
          <p role="alert" className="mb-4 text-danger">
            {prev.error.message}
          </p>
        )}
      </div>

      {rows.length === 0 && !isLibur ? (
        <p className="no-print text-sm text-muted">Belum ada anggota aktif.</p>
      ) : (
        <PotonganForm
          rows={rows}
          tahun={tahun}
          bulan={bulan}
          tanggal={defTanggal}
          libur={isLibur}
          editable={writer}
        />
      )}

      <PotonganBatchesList batches={done} writer={writer} />
    </>
  );
}