import { requireProfile } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { formatRupiah, formatTanggal, NAMA_BULAN, todayJakarta } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { PrintButton } from "@/components/print-button";

type Bon = { nama: string; sisa: number; tanggal_jatuh_tempo: string };
type Loan = { id: string; nama: string; tanggal_mulai: string; sisa_pokok: number; sisa_bulan: number; angsuran_pokok: number; jasa_bulanan: number };
type Due = { nama: string; nominal: number };

const days = (a: string, b: string) => Math.floor((Date.parse(a) - Date.parse(b)) / 86400000);
const BUCKETS: [string, (d: number) => boolean][] = [["Belum jatuh tempo", (d) => d <= 0], ["Terlambat 1–30 hari", (d) => d >= 1 && d <= 30], ["Terlambat 31–60 hari", (d) => d >= 31 && d <= 60], ["Terlambat > 60 hari", (d) => d > 60]];

export default async function UmurPiutangPage() {
  await requireProfile();
  const supabase = await createClient();
  const today = todayJakarta();
  const y = Number(today.slice(0, 4)), m = Number(today.slice(5, 7));
  const lastM = m - 1;

  const [bonsRes, loansRes, duesRes, fyRes] = await Promise.all([
    supabase.from("v_bons").select("nama,sisa,tanggal_jatuh_tempo").in("status", ["aktif", "jatuh_tempo"]).order("tanggal_jatuh_tempo"),
    supabase.from("v_loans").select("id,nama,tanggal_mulai,sisa_pokok,sisa_bulan,angsuran_pokok,jasa_bulanan").eq("status", "berjalan").order("nama"),
    supabase.from("v_member_dues").select("nama,nominal").eq("lunas", false),
    supabase.from("fiscal_years").select("bulan_libur").eq("tahun", y).maybeSingle(),
  ]);
  const bons = (bonsRes.data ?? []) as Bon[], loans = (loansRes.data ?? []) as Loan[], dues = (duesRes.data ?? []) as Due[];
  const libur = fyRes.data?.bulan_libur as number | null | undefined;

  let belumBayar: Loan[] = [];
  if (lastM >= 1 && lastM !== libur) {
    const { data: paid } = await supabase.from("loan_payments").select("loan_id").eq("tahun", y).eq("jenis", "angsuran").eq("periode_bulan", lastM);
    const paidSet = new Set(((paid ?? []) as { loan_id: string }[]).map((p) => p.loan_id));
    const first = `${y}-${String(lastM).padStart(2, "0")}-01`;
    belumBayar = loans.filter((l) => l.tanggal_mulai < first && !paidSet.has(l.id));
  }
  const dueByNama = new Map<string, number>();
  dues.forEach((d) => dueByNama.set(d.nama, (dueByNama.get(d.nama) ?? 0) + Number(d.nominal)));

  return (
    <>
      <PageHeader title={`Umur piutang per ${formatTanggal(today)}`} action={<PrintButton />} />

      <section className="mb-10 max-w-3xl">
        <h2 className="font-display mb-3 border-b border-line pb-2 text-lg font-semibold">Bon</h2>
        <table className="w-full text-sm"><tbody>
          {BUCKETS.map(([label, test]) => {
            const items = bons.filter((b) => test(days(today, b.tanggal_jatuh_tempo)));
            return (
              <tr key={label} className="border-b border-line align-top">
                <td className="py-2 pr-4 font-medium">{label}</td>
                <td className="py-2 pr-4 text-muted">{items.length ? items.map((b) => `${b.nama} (${days(today, b.tanggal_jatuh_tempo) > 0 ? days(today, b.tanggal_jatuh_tempo) + " hr" : "jatuh tempo " + formatTanggal(b.tanggal_jatuh_tempo)})`).join(", ") : "—"}</td>
                <td className="py-2 text-right tabular-nums">{formatRupiah(items.reduce((a, b) => a + Number(b.sisa), 0))}</td>
              </tr>
            );
          })}
        </tbody>
        <tfoot><tr className="border-t-[3px] border-double border-ink font-medium"><td className="pt-2">Total piutang bon</td><td /><td className="pt-2 text-right tabular-nums">{formatRupiah(bons.reduce((a, b) => a + Number(b.sisa), 0))}</td></tr></tfoot></table>
      </section>

      <section className="mb-10 max-w-3xl">
        <h2 className="font-display mb-1 text-lg font-semibold">Angsuran pinjaman bulan lalu belum dibayar</h2>
        <p className="mb-3 border-b border-line pb-2 text-sm text-muted">{lastM < 1 ? "Berlaku mulai Februari." : lastM === libur ? `${NAMA_BULAN[lastM - 1]} adalah bulan libur.` : `Periode ${NAMA_BULAN[lastM - 1]} ${y}.`}</p>
        {belumBayar.length === 0 ? <p className="text-sm text-muted">Tidak ada.</p> : (
          <table className="w-full text-sm"><tbody>{belumBayar.map((l) => (
            <tr key={l.id} className="border-b border-line"><td className="py-1.5 pr-4">{l.nama}</td><td className="py-1.5 pr-4 text-muted">{l.sisa_bulan} bulan lagi</td>
              <td className="py-1.5 text-right tabular-nums text-danger">{formatRupiah(Number(l.angsuran_pokok) + Number(l.jasa_bulanan))}</td></tr>))}</tbody></table>
        )}
      </section>

      <section className="mb-10 max-w-3xl">
        <h2 className="font-display mb-3 border-b border-line pb-2 text-lg font-semibold">Piutang pinjaman berjalan</h2>
        <table className="w-full text-sm"><tbody>
          {loans.map((l) => <tr key={l.id} className="border-b border-line"><td className="py-1.5 pr-4">{l.nama}</td><td className="py-1.5 pr-4 text-muted">{l.sisa_bulan} bulan lagi</td><td className="py-1.5 text-right tabular-nums">{formatRupiah(l.sisa_pokok)}</td></tr>)}
        </tbody><tfoot><tr className="border-t-[3px] border-double border-ink font-medium"><td className="pt-2">Total ({loans.length} pinjaman)</td><td /><td className="pt-2 text-right tabular-nums">{formatRupiah(loans.reduce((a, l) => a + Number(l.sisa_pokok), 0))}</td></tr></tfoot></table>
      </section>

      <section className="max-w-3xl">
        <h2 className="font-display mb-3 border-b border-line pb-2 text-lg font-semibold">Tagihan setoran anggota baru</h2>
        {dueByNama.size === 0 ? <p className="text-sm text-muted">Tidak ada.</p> : (
          <table className="w-full text-sm"><tbody>{[...dueByNama.entries()].map(([n, v]) => <tr key={n} className="border-b border-line"><td className="py-1.5 pr-4">{n}</td><td className="py-1.5 text-right tabular-nums">{formatRupiah(v)}</td></tr>)}</tbody></table>
        )}
      </section>
    </>
  );
}
