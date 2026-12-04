import Link from "next/link";
import { requireProfile } from "@/lib/auth/session";
import { canWriteTransactions } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";
import { formatRupiah, formatTanggal, todayJakarta } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { ActionForm } from "@/components/action-form";
import { bayarBon, createBon, deleteBon, konversiBon } from "@/features/bon/actions";

type Bon = { id: string; nama: string; nominal: number; pokok_terbayar: number; sisa: number; jasa_dibayar: number; tanggal_pinjam: string; tanggal_jatuh_tempo: string; biaya_jasa: number; status: string; tanggal_terakhir: string | null; is_migrasi: boolean };
type Member = { id: string; nip: string; nama: string };

const FILTERS: Record<string, { label: string; statuses: string[] }> = {
  belum: { label: "Belum lunas", statuses: ["aktif", "jatuh_tempo"] },
  lunas: { label: "Lunas", statuses: ["lunas"] },
  konversi: { label: "Dikonversi", statuses: ["dikonversi"] },
  semua: { label: "Semua", statuses: ["aktif", "jatuh_tempo", "lunas", "dikonversi"] },
};
const STATUS: Record<string, { label: string; cls: string }> = {
  aktif: { label: "Aktif", cls: "text-ink" }, jatuh_tempo: { label: "Jatuh tempo", cls: "text-danger" },
  lunas: { label: "Lunas", cls: "text-ok" }, dikonversi: { label: "Dikonversi", cls: "text-muted" },
};

export default async function BonPage({ searchParams }: { searchParams: Promise<{ f?: string; baru?: string }> }) {
  const me = await requireProfile();
  const writer = canWriteTransactions(me.role);
  const sp = await searchParams;
  const filter = FILTERS[sp.f ?? ""] ? (sp.f as string) : "belum";
  const supabase = await createClient();
  const today = todayJakarta();

  const [bonsRes, openRes, memRes, setRes] = await Promise.all([
    supabase.from("v_bons").select("id,nama,nominal,pokok_terbayar,sisa,jasa_dibayar,tanggal_pinjam,tanggal_jatuh_tempo,biaya_jasa,status,tanggal_terakhir,is_migrasi")
      .in("status", FILTERS[filter].statuses).order("tanggal_jatuh_tempo"),
    supabase.from("v_bons").select("status,piutang").in("status", ["aktif", "jatuh_tempo"]),
    supabase.from("members").select("id,nip,nama").eq("status", "aktif").order("nama"),
    supabase.from("app_settings").select("biaya_jasa_bon,bon_jatuh_tempo_hari,tenor_maks_bulan").maybeSingle(),
  ]);
  const bons = (bonsRes.data ?? []) as Bon[];
  const open = (openRes.data ?? []) as { status: string; piutang: number }[];
  const members = (memRes.data ?? []) as Member[];
  const piutang = open.reduce((a, b) => a + Number(b.piutang), 0);
  const overdue = open.filter((b) => b.status === "jatuh_tempo");
  const tenorMaks = Number(setRes.data?.tenor_maks_bulan ?? 60);
  const jasaBon = Number(setRes.data?.biaya_jasa_bon ?? 0);

  return (
    <>
      <PageHeader title="Bon" description="Pinjaman jangka pendek. Boleh dibayar sebagian; jasa flat hanya bila lewat jatuh tempo." />

      <dl className="mb-6 grid max-w-2xl grid-cols-3 gap-4 text-sm">
        <div><dt className="text-muted">Piutang bon (sisa)</dt><dd className="font-display text-xl font-semibold tabular-nums">{formatRupiah(piutang)}</dd></div>
        <div><dt className="text-muted">Belum lunas</dt><dd className="font-display text-xl font-semibold">{open.length}</dd></div>
        <div><dt className="text-muted">Jatuh tempo</dt><dd className={`font-display text-xl font-semibold ${overdue.length ? "text-danger" : ""}`}>{overdue.length}</dd></div>
      </dl>

      {writer && (
        <details open={sp.baru === "1"} className="mb-8 border border-line bg-white p-4">
          <summary className="cursor-pointer font-medium">Catat bon baru</summary>
          <ActionForm action={createBon} submitLabel="Catat bon" resetOnSuccess className="mt-4">
            <div className="grid gap-4 sm:grid-cols-4">
              <div className="sm:col-span-2"><label className="label">Anggota</label>
                <select name="member_id" required defaultValue="" className="input" aria-label="Anggota"><option value="" disabled>Pilih anggota</option>
                  {members.map((m) => <option key={m.id} value={m.id}>{m.nama} ({m.nip})</option>)}</select></div>
              <div><label className="label" htmlFor="bn">Nominal (Rp)</label><input id="bn" name="nominal" type="number" inputMode="numeric" min={1} required className="input" /></div>
              <div><label className="label" htmlFor="bp">Tanggal pinjam</label><input id="bp" name="tanggal_pinjam" type="date" defaultValue={today} required className="input" /></div>
              <div className="sm:col-span-2"><label className="label" htmlFor="bt">Jatuh tempo (kosong = {setRes.data?.bon_jatuh_tempo_hari ?? 30} hari)</label><input id="bt" name="tanggal_jatuh_tempo" type="date" className="input" /></div>
            </div>
            <p className="mt-2 text-sm text-muted">Jasa bon {formatRupiah(jasaBon)} (flat) hanya dikenakan jika dibayar setelah jatuh tempo.</p>
          </ActionForm>
        </details>
      )}

      <nav className="mb-4 flex gap-1 text-sm" aria-label="Filter bon">
        {Object.entries(FILTERS).map(([k, v]) => (
          <Link key={k} href={`/bon?f=${k}`} aria-current={k === filter ? "page" : undefined}
            className={`border-b-2 px-3 py-1.5 ${k === filter ? "border-amber font-medium" : "border-transparent text-muted hover:text-ink"}`}>{v.label}</Link>
        ))}
      </nav>

      {bons.length === 0 ? <p className="text-sm text-muted">Tidak ada bon pada filter ini.</p> : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b-2 border-ink"><tr>
              <th className="py-2 pr-4 font-medium">Anggota</th><th className="py-2 pr-4 text-right font-medium">Nominal</th>
              <th className="py-2 pr-4 text-right font-medium">Sisa</th><th className="py-2 pr-4 font-medium">Jatuh tempo</th>
              <th className="py-2 pr-4 font-medium">Status</th>{writer && <th className="py-2 font-medium">Tindakan</th>}
            </tr></thead>
            <tbody>
              {bons.map((b) => {
                const live = b.status === "aktif" || b.status === "jatuh_tempo";
                const jasaDefault = today > b.tanggal_jatuh_tempo && Number(b.jasa_dibayar) === 0 ? Number(b.biaya_jasa) : 0;
                return (
                  <tr key={b.id} className="border-b border-line align-top">
                    <td className="py-2.5 pr-4">{b.nama}<span className="block text-muted">dipinjam {formatTanggal(b.tanggal_pinjam)}</span></td>
                    <td className="py-2.5 pr-4 text-right tabular-nums">{formatRupiah(b.nominal)}{Number(b.pokok_terbayar) > 0 && <span className="block text-muted">terbayar {formatRupiah(b.pokok_terbayar)}</span>}</td>
                    <td className="py-2.5 pr-4 text-right tabular-nums">{formatRupiah(b.sisa)}</td>
                    <td className="py-2.5 pr-4">{formatTanggal(b.tanggal_jatuh_tempo)}</td>
                    <td className={`py-2.5 pr-4 ${STATUS[b.status]?.cls}`}>{STATUS[b.status]?.label}{b.status === "lunas" && b.tanggal_terakhir && ` ${formatTanggal(b.tanggal_terakhir)}`}</td>
                    {writer && (
                      <td className="py-2.5">
                        {live && (
                          <div className="space-y-1">
                            <details><summary className="cursor-pointer underline-offset-4 hover:underline">Bayar</summary>
                              <ActionForm action={bayarBon} submitLabel="Catat pembayaran" className="mt-2">
                                <input type="hidden" name="bon_id" value={b.id} />
                                <div className="grid grid-cols-2 gap-2">
                                  <div><label className="label" htmlFor={`bt${b.id}`}>Tanggal</label><input id={`bt${b.id}`} name="tanggal" type="date" defaultValue={today} required className="input" /></div>
                                  <div><label className="label" htmlFor={`bk${b.id}`}>Pokok (Rp)</label><input id={`bk${b.id}`} name="pokok" type="number" inputMode="numeric" min={1} max={Number(b.sisa)} defaultValue={Number(b.sisa)} className="input" /></div>
                                  <div className="col-span-2"><label className="label" htmlFor={`bj${b.id}`}>Jasa (Rp)</label><input id={`bj${b.id}`} name="jasa" type="number" inputMode="numeric" min={0} defaultValue={jasaDefault} className="input" /></div>
                                </div>
                                <p className="mt-1 text-muted">Kurangi pokok untuk membayar sebagian (cicil).</p>
                              </ActionForm></details>
                            {b.status === "jatuh_tempo" && (
                              <details><summary className="cursor-pointer underline-offset-4 hover:underline">Konversi sisa ke pinjaman</summary>
                                <ActionForm action={konversiBon} submitLabel="Konversi" className="mt-2"
                                  confirmText={`Konversi sisa bon ${b.nama} ${formatRupiah(b.sisa)} menjadi pinjaman reguler?`}>
                                  <input type="hidden" name="bon_id" value={b.id} />
                                  <div className="grid grid-cols-2 gap-2">
                                    <div><label className="label" htmlFor={`t${b.id}`}>Tenor (bulan)</label><input id={`t${b.id}`} name="tenor" type="number" min={1} max={tenorMaks} required className="input" /></div>
                                    <div><label className="label" htmlFor={`m${b.id}`}>Mulai</label><input id={`m${b.id}`} name="tanggal_mulai" type="date" defaultValue={today} required className="input" /></div>
                                  </div>
                                  <p className="mt-1 text-muted">Jasa mengikuti skema aktif saat ini.</p>
                                </ActionForm></details>
                            )}
                          </div>
                        )}
                        {!b.is_migrasi && live && Number(b.pokok_terbayar) === 0 && (
                          <ActionForm action={deleteBon} submitLabel="Hapus" variant="danger" confirmText="Hapus bon ini? (koreksi salah input)"><input type="hidden" name="id" value={b.id} /></ActionForm>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
