import Link from "next/link";
import { notFound } from "next/navigation";
import { requireProfile } from "@/lib/auth/session";
import { canWriteTransactions } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";
import { formatRupiah, formatTanggal, NAMA_BULAN, todayJakarta } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { ActionForm } from "@/components/action-form";
import { deleteLoan, deletePayment } from "@/features/pinjaman/actions";
import { PelunasanForm } from "./pelunasan-form";

type Loan = { id: string; nama: string; nip: string; sumber: string; tanggal_mulai: string; pokok: number; tenor_bulan: number; angsuran_pokok: number; jasa_bulanan: number; sisa_bulan: number; sisa_pokok: number; bulan_terbayar: number; pokok_terbayar: number; jasa_terbayar: number; pinalti_terbayar: number; status: string };
type Pay = { pinalti_satuan: string | null; id: string; tanggal: string; jenis: string; periode_bulan: number | null; pokok_dibayar: number; jasa_dibayar: number; pinalti_jasa: number; pinalti_kali: number | null; pinalti_manual: boolean };

const SUMBER: Record<string, string> = { baru: "Pinjaman baru", migrasi: "Saldo awal", konversi_bon: "Konversi dari bon" };

export default async function PinjamanDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireProfile();
  const writer = canWriteTransactions(me.role);
  const { id } = await params;
  const supabase = await createClient();
  const [loanRes, payRes, setRes] = await Promise.all([
    supabase.from("v_loans").select("*").eq("id", id).maybeSingle(),
    supabase.from("loan_payments").select("id,tanggal,jenis,periode_bulan,pokok_dibayar,jasa_dibayar,pinalti_jasa,pinalti_kali,pinalti_satuan,pinalti_manual").eq("loan_id", id).order("tanggal", { ascending: false }).order("created_at", { ascending: false }),
    supabase.rpc("rpc_preview_pelunasan", { p_loan: id }),
  ]);
  if (!loanRes.data) notFound();
  const l = loanRes.data as Loan, pays = (payRes.data ?? []) as Pay[];
  const pv = (setRes.data?.[0] ?? null) as { dasar: string; satuan: string; nilai_default: number } | null;

  return (
    <>
      <PageHeader title={l.nama} description={`${SUMBER[l.sumber] ?? l.sumber} · NIP ${l.nip}`} action={<Link href="/pinjaman" className="btn-quiet">Kembali</Link>} />

      <dl className="mb-8 grid max-w-3xl grid-cols-2 gap-x-8 gap-y-3 text-sm sm:grid-cols-4">
        {[
          ["Status", l.status === "lunas" ? "Lunas" : `${l.sisa_bulan} bulan lagi`],
          ["Terbayar", `${l.bulan_terbayar} dari ${l.tenor_bulan} bulan`],
          ["Angsuran pokok", formatRupiah(l.angsuran_pokok)],
          ["Jasa per bulan", formatRupiah(l.jasa_bulanan)],
          ["Pokok awal", l.sumber === "migrasi" ? `${formatRupiah(l.pokok)} (sisa saat saldo awal)` : formatRupiah(l.pokok)],
          ["Pokok terbayar", formatRupiah(l.pokok_terbayar)],
          ["Jasa + pinalti terbayar", formatRupiah(Number(l.jasa_terbayar) + Number(l.pinalti_terbayar))],
          ["Sisa pokok (piutang)", formatRupiah(l.sisa_pokok)],
        ].map(([k, v]) => <div key={k}><dt className="text-muted">{k}</dt><dd className="font-medium tabular-nums">{v}</dd></div>)}
      </dl>

      {writer && l.status === "berjalan" && pv && (
        <section className="mb-10">
          <h2 className="font-display mb-3 border-b border-line pb-2 text-lg font-semibold">Pelunasan dipercepat</h2>
          <PelunasanForm loanId={l.id} sisaPokok={Number(l.sisa_pokok)} jasaBulanan={Number(l.jasa_bulanan)} bulanTerbayar={l.bulan_terbayar} tenor={l.tenor_bulan}
            dasar={pv.dasar} satuan={pv.satuan} nilaiDefault={Number(pv.nilai_default)} today={todayJakarta()} />
        </section>
      )}

      <section className="mb-10">
        <h2 className="font-display mb-3 border-b border-line pb-2 text-lg font-semibold">Riwayat pembayaran</h2>
        {pays.length === 0 ? <p className="text-sm text-muted">Belum ada pembayaran.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b-2 border-ink"><tr>
                <th className="py-2 pr-4 font-medium">Tanggal</th><th className="py-2 pr-4 font-medium">Jenis</th>
                <th className="py-2 pr-4 text-right font-medium">Pokok</th><th className="py-2 pr-4 text-right font-medium">Jasa</th><th className="py-2 pr-4 text-right font-medium">Pinalti</th><th className="py-2" />
              </tr></thead>
              <tbody>
                {pays.map((p) => (
                  <tr key={p.id} className="border-b border-line">
                    <td className="py-1.5 pr-4 whitespace-nowrap">{formatTanggal(p.tanggal)}</td>
                    <td className="py-1.5 pr-4">{p.jenis === "pelunasan" ? "Pelunasan" : `Angsuran ${p.periode_bulan ? NAMA_BULAN[p.periode_bulan - 1] : ""}`}</td>
                    <td className="py-1.5 pr-4 text-right tabular-nums">{formatRupiah(p.pokok_dibayar)}</td>
                    <td className="py-1.5 pr-4 text-right tabular-nums">{formatRupiah(p.jasa_dibayar)}</td>
                    <td className="py-1.5 pr-4 text-right tabular-nums">{p.pinalti_jasa > 0 ? `${formatRupiah(p.pinalti_jasa)}${p.pinalti_kali != null ? ` (${p.pinalti_kali}${p.pinalti_satuan ?? "×"})` : p.pinalti_manual ? " (manual)" : ""}` : "—"}</td>
                    <td className="py-1.5 text-right">{writer && <ActionForm action={deletePayment} submitLabel="Hapus" variant="danger" confirmText="Hapus pembayaran ini?"><input type="hidden" name="id" value={p.id} /><input type="hidden" name="loan_id" value={l.id} /></ActionForm>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {writer && l.sumber !== "migrasi" && pays.length === 0 && (
        <ActionForm action={deleteLoan} submitLabel="Hapus pinjaman (koreksi salah input)" variant="danger" confirmText="Hapus pinjaman ini?"><input type="hidden" name="id" value={l.id} /></ActionForm>
      )}
    </>
  );
}
