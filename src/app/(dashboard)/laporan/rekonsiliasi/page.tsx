import { requireProfile } from "@/lib/auth/session";
import { MoneyInput } from "@/components/money-input";
import { canWriteTransactions } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";
import { formatRupiah, formatTanggal, todayJakarta } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { ActionForm } from "@/components/action-form";
import { catatRekonsiliasi } from "@/features/laporan/actions";

type Rec = { id: string; tanggal: string; saldo_buku: number; saldo_fisik: number; selisih: number; keterangan: string | null };

export default async function RekonsiliasiPage() {
  const me = await requireProfile();
  const writer = canWriteTransactions(me.role);
  const supabase = await createClient();
  const today = todayJakarta();
  const [buku, hist] = await Promise.all([
    supabase.rpc("rpc_saldo_kas", { p_tanggal: today }),
    supabase.from("kas_reconciliations").select("id,tanggal,saldo_buku,saldo_fisik,selisih,keterangan").order("tanggal", { ascending: false }).order("created_at", { ascending: false }).limit(20),
  ]);
  const rows = (hist.data ?? []) as Rec[];

  return (
    <>
      <PageHeader title="Rekonsiliasi kas" description="Cocokkan saldo buku dengan hitungan kas tunai + saldo rekening bank." />
      <p className="mb-8"><span className="text-sm text-muted">Saldo buku hari ini</span><br /><span className="font-display text-3xl font-semibold tabular-nums">{buku.data != null ? formatRupiah(Number(buku.data)) : "—"}</span></p>

      {writer && (
        <section className="mb-10 max-w-3xl">
          <h2 className="font-display mb-3 border-b border-line pb-2 text-lg font-semibold">Catat rekonsiliasi</h2>
          <ActionForm action={catatRekonsiliasi} submitLabel="Catat rekonsiliasi" resetOnSuccess>
            <div className="grid gap-4 sm:grid-cols-3">
              <div><label className="label" htmlFor="rk-t">Tanggal</label><input id="rk-t" name="tanggal" type="date" defaultValue={today} required className="input" /></div>
              <div><label className="label" htmlFor="rk-f">Kas tunai + saldo bank (Rp)</label><MoneyInput id="rk-f" name="saldo_fisik" required className="input" /></div>
              <div><label className="label" htmlFor="rk-k">Keterangan (wajib jika selisih)</label><input id="rk-k" name="keterangan" className="input" /></div>
            </div>
            <p className="mt-2 text-sm text-muted">Sistem membandingkan dengan saldo buku pada tanggal yang dipilih. Selisih tidak bisa disimpan tanpa keterangan.</p>
          </ActionForm>
        </section>
      )}

      <section>
        <h2 className="font-display mb-3 border-b border-line pb-2 text-lg font-semibold">Riwayat</h2>
        {rows.length === 0 ? <p className="text-sm text-muted">Belum ada rekonsiliasi.</p> : (
          <div className="overflow-x-auto"><table className="w-full text-left text-sm">
            <thead className="border-b-2 border-ink"><tr><th className="py-2 pr-4 font-medium">Tanggal</th><th className="py-2 pr-4 text-right font-medium">Saldo buku</th><th className="py-2 pr-4 text-right font-medium">Saldo fisik</th><th className="py-2 pr-4 text-right font-medium">Selisih</th><th className="py-2 font-medium">Keterangan</th></tr></thead>
            <tbody>{rows.map((x) => (
              <tr key={x.id} className="border-b border-line">
                <td className="py-1.5 pr-4 whitespace-nowrap">{formatTanggal(x.tanggal)}</td>
                <td className="py-1.5 pr-4 text-right tabular-nums">{formatRupiah(x.saldo_buku)}</td>
                <td className="py-1.5 pr-4 text-right tabular-nums">{formatRupiah(x.saldo_fisik)}</td>
                <td className={`py-1.5 pr-4 text-right tabular-nums ${Number(x.selisih) === 0 ? "text-ok" : "text-danger"}`}>{Number(x.selisih) === 0 ? "cocok" : formatRupiah(x.selisih)}</td>
                <td className="py-1.5 text-muted">{x.keterangan}</td>
              </tr>))}</tbody>
          </table></div>
        )}
      </section>
    </>
  );
}
