import { requireProfile } from "@/lib/auth/session";
import { MoneyInput } from "@/components/money-input";
import { canWriteTransactions } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";
import { formatRupiah, formatTanggal, todayJakarta } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { ActionForm } from "@/components/action-form";
import { createSantunan, deleteSantunan } from "@/features/operasional/actions";

type Entry = { id: number; tanggal: string; jenis: string; masuk: number; keluar: number; keterangan: string | null; nama_penerima: string | null; saldo: number };
const JENIS: Record<string, string> = { saldo_awal: "Saldo awal", alokasi_shu: "Alokasi SHU", sisa_honor_pengurus: "Sisa honor pengurus", penggunaan: "Santunan", penyesuaian: "Penyesuaian" };

export default async function DanaSosialPage() {
  const me = await requireProfile();
  const writer = canWriteTransactions(me.role);
  const supabase = await createClient();
  const [led, mem] = await Promise.all([
    supabase.from("v_dana_sosial").select("id,tanggal,jenis,masuk,keluar,keterangan,nama_penerima,saldo").order("tanggal").order("id"),
    supabase.from("members").select("id,nama,nip").eq("status", "aktif").order("nama"),
  ]);
  const entries = (led.data ?? []) as Entry[];
  const saldo = entries.length ? Number(entries[entries.length - 1].saldo) : 0;
  const members = (mem.data ?? []) as { id: string; nama: string; nip: string }[];

  return (
    <>
      <PageHeader title="Dana sosial" description="Buku kas lintas tahun: saldo awal + alokasi SHU 2,5% + sisa honor pengurus − santunan." />
      <p className="mb-3 max-w-2xl text-sm text-muted">Dana sosial <b>bukan kas terpisah</b>: uangnya berada di kas yang sama, tetapi dicatat sebagai dana terikat di Pasiva. Dana bertambah dari 2,5% SHU dan sisa honor pengurus (saat Tutup Buku, tanpa gerakan kas), dan berkurang hanya lewat santunan di bawah ini. Jangan mencatat santunan sebagai pengeluaran biasa, karena akan mengurangi SHU, bukan dana sosial.</p>
      <p className="mb-8"><span className="text-sm text-muted">Saldo saat ini</span><br /><span className="font-display text-3xl font-semibold tabular-nums">{formatRupiah(saldo)}</span></p>

      {writer && (
        <section className="mb-10">
          <h2 className="font-display mb-3 border-b border-line pb-2 text-lg font-semibold">Catat santunan</h2>
          <ActionForm action={createSantunan} submitLabel="Catat santunan" resetOnSuccess className="border border-line bg-white p-4">
            <div className="grid gap-4 sm:grid-cols-4">
              <div><label className="label" htmlFor="ds-m">Penerima (anggota)</label>
                <select id="ds-m" name="member_id" defaultValue="" className="input"><option value="">— bukan anggota / umum —</option>
                  {members.map((m) => <option key={m.id} value={m.id}>{m.nama} ({m.nip})</option>)}</select></div>
              <div><label className="label" htmlFor="ds-t">Tanggal</label><input id="ds-t" name="tanggal" type="date" defaultValue={todayJakarta()} required className="input" /></div>
              <div><label className="label" htmlFor="ds-n">Nominal (Rp)</label><MoneyInput id="ds-n" name="nominal" required className="input" /></div>
              <div><label className="label" htmlFor="ds-k">Keterangan</label><input id="ds-k" name="keterangan" placeholder="mis. sakit, duka" className="input" /></div>
            </div>
          </ActionForm>
        </section>
      )}

      <section>
        <h2 className="font-display mb-3 border-b border-line pb-2 text-lg font-semibold">Buku kas dana sosial</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b-2 border-ink"><tr>
              <th className="py-2 pr-4 font-medium">Tanggal</th><th className="py-2 pr-4 font-medium">Uraian</th>
              <th className="py-2 pr-4 text-right font-medium">Masuk</th><th className="py-2 pr-4 text-right font-medium">Keluar</th><th className="py-2 text-right font-medium">Saldo</th><th className="py-2" />
            </tr></thead>
            <tbody>
              {entries.map((e) => (
                <tr key={e.id} className="border-b border-line">
                  <td className="py-1.5 pr-4 whitespace-nowrap">{formatTanggal(e.tanggal)}</td>
                  <td className="py-1.5 pr-4">{JENIS[e.jenis]}{e.nama_penerima && ` · ${e.nama_penerima}`}{e.keterangan && <span className="text-muted"> · {e.keterangan}</span>}</td>
                  <td className="py-1.5 pr-4 text-right tabular-nums">{Number(e.masuk) > 0 ? formatRupiah(e.masuk) : ""}</td>
                  <td className="py-1.5 pr-4 text-right tabular-nums">{Number(e.keluar) > 0 ? formatRupiah(e.keluar) : ""}</td>
                  <td className="py-1.5 text-right font-medium tabular-nums">{formatRupiah(e.saldo)}</td>
                  <td className="py-1.5 pl-2 text-right">{writer && e.jenis === "penggunaan" && <ActionForm action={deleteSantunan} submitLabel="Hapus" variant="danger" confirmText="Hapus santunan ini?"><input type="hidden" name="id" value={e.id} /></ActionForm>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
