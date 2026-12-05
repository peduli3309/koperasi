import { requireProfile } from "@/lib/auth/session";
import { MoneyInput } from "@/components/money-input";
import { canWriteTransactions } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";
import { formatRupiah, formatTanggal, todayJakarta } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { ActionForm } from "@/components/action-form";
import { addCategory, catatBankBulanan, createExpense, createIncome, deleteExpense, deleteIncome } from "@/features/operasional/actions";

type Cat = { id: number; nama: string };
type Exp = { id: string; tanggal: string; nominal: number; keterangan: string | null; expense_categories: { nama: string } | null };
type Inc = { id: string; tanggal: string; kategori: string; nominal: number; keterangan: string | null };

const Section = ({ id, title, note, children }: { id?: string; title: string; note?: string; children: React.ReactNode }) => (
  <section id={id} className="mb-10 scroll-mt-4">
    <h2 className="font-display border-b border-line pb-2 text-lg font-semibold">{title}</h2>
    {note && <p className="mt-2 text-sm text-muted">{note}</p>}
    <div className="mt-3">{children}</div>
  </section>
);
const Num = ({ label, name }: { label: string; name: string }) => (
  <div><label className="label" htmlFor={name}>{label}</label><MoneyInput id={name} name={name} /></div>
);

export default async function OperasionalPage() {
  const me = await requireProfile();
  const writer = canWriteTransactions(me.role);
  const supabase = await createClient();
  const today = todayJakarta();
  const [cats, exps, incs] = await Promise.all([
    supabase.from("expense_categories").select("id,nama").eq("aktif", true).order("urutan").order("nama"),
    supabase.from("expenses").select("id,tanggal,nominal,keterangan,expense_categories(nama)").order("tanggal", { ascending: false }).order("created_at", { ascending: false }).limit(30),
    supabase.from("other_incomes").select("id,tanggal,kategori,nominal,keterangan").order("tanggal", { ascending: false }).order("created_at", { ascending: false }).limit(15),
  ]);
  const categories = (cats.data ?? []) as Cat[];
  const expenses = (exps.data ?? []) as unknown as Exp[];
  const incomes = (incs.data ?? []) as Inc[];

  return (
    <>
      <PageHeader title="Operasional" description="Pengeluaran, bagi hasil bank, dan pendapatan lain." />

      {writer && (
        <>
          <Section id="bank" title="Catatan bank bulanan" note="Isi dari rekening koran. Kolom kosong dilewati. Bunga menjadi pendapatan; admin, SMS, transfer, dan pajak menjadi pengeluaran.">
            <ActionForm action={catatBankBulanan} submitLabel="Catat bank bulanan" resetOnSuccess className="border border-line bg-white p-4">
              <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
                <div><label className="label" htmlFor="bb-t">Tanggal</label><input id="bb-t" name="tanggal" type="date" defaultValue={today} required className="input" /></div>
                <Num label="Bunga / bagi hasil (Rp)" name="bunga" /><Num label="Administrasi (Rp)" name="admin" /><Num label="SMS banking (Rp)" name="sms" />
                <Num label="Transfer (Rp)" name="transfer" /><Num label="Pajak (Rp)" name="pajak" />
              </div>
            </ActionForm>
          </Section>

          <Section title="Catat pengeluaran">
            <ActionForm action={createExpense} submitLabel="Catat pengeluaran" resetOnSuccess className="border border-line bg-white p-4">
              <div className="grid gap-4 sm:grid-cols-4">
                <div><label className="label" htmlFor="ex-k">Kategori</label>
                  <select id="ex-k" name="category_id" required defaultValue="" className="input"><option value="" disabled>Pilih kategori</option>
                    {categories.map((c) => <option key={c.id} value={c.id}>{c.nama}</option>)}</select></div>
                <div><label className="label" htmlFor="ex-t">Tanggal</label><input id="ex-t" name="tanggal" type="date" defaultValue={today} required className="input" /></div>
                <div><label className="label" htmlFor="ex-n">Nominal (Rp)</label><MoneyInput id="ex-n" name="nominal" required className="input" /></div>
                <div><label className="label" htmlFor="ex-c">Keterangan</label><input id="ex-c" name="keterangan" className="input" /></div>
              </div>
            </ActionForm>
            <details className="mt-3 text-sm"><summary className="cursor-pointer text-muted">Tambah kategori baru</summary>
              <ActionForm action={addCategory} submitLabel="Tambah kategori" resetOnSuccess className="mt-2 max-w-sm"><input name="nama" required placeholder="mis. Biaya cetak laporan" className="input" aria-label="Nama kategori" /></ActionForm>
            </details>
          </Section>

          <Section title="Catat pendapatan lain" note="Pendapatan di luar jasa pinjaman, misalnya bagi hasil rekening yang dicatat terpisah.">
            <ActionForm action={createIncome} submitLabel="Catat pendapatan" resetOnSuccess className="border border-line bg-white p-4">
              <div className="grid gap-4 sm:grid-cols-4">
                <div><label className="label" htmlFor="in-k">Jenis</label><select id="in-k" name="kategori" className="input" defaultValue="lainnya"><option value="bagi_hasil_bank">Bagi hasil rekening bank</option><option value="lainnya">Pendapatan lain</option></select></div>
                <div><label className="label" htmlFor="in-t">Tanggal</label><input id="in-t" name="tanggal" type="date" defaultValue={today} required className="input" /></div>
                <div><label className="label" htmlFor="in-n">Nominal (Rp)</label><MoneyInput id="in-n" name="nominal" required className="input" /></div>
                <div><label className="label" htmlFor="in-c">Keterangan</label><input id="in-c" name="keterangan" className="input" /></div>
              </div>
            </ActionForm>
          </Section>
        </>
      )}

      <Section title="Pengeluaran terbaru" note="30 catatan terakhir.">
        {expenses.length === 0 ? <p className="text-sm text-muted">Belum ada pengeluaran.</p> : (
          <table className="w-full text-left text-sm"><tbody>
            {expenses.map((e) => (
              <tr key={e.id} className="border-b border-line">
                <td className="py-1.5 pr-3 whitespace-nowrap">{formatTanggal(e.tanggal)}</td>
                <td className="py-1.5 pr-3">{e.expense_categories?.nama}{e.keterangan && <span className="text-muted"> · {e.keterangan}</span>}</td>
                <td className="py-1.5 pr-3 text-right tabular-nums">{formatRupiah(e.nominal)}</td>
                <td className="py-1.5 text-right">{writer && <ActionForm action={deleteExpense} submitLabel="Hapus" variant="danger" confirmText="Hapus pengeluaran ini?"><input type="hidden" name="id" value={e.id} /></ActionForm>}</td>
              </tr>
            ))}
          </tbody></table>
        )}
      </Section>

      <Section title="Pendapatan lain terbaru">
        {incomes.length === 0 ? <p className="text-sm text-muted">Belum ada pendapatan lain.</p> : (
          <table className="w-full text-left text-sm"><tbody>
            {incomes.map((i) => (
              <tr key={i.id} className="border-b border-line">
                <td className="py-1.5 pr-3 whitespace-nowrap">{formatTanggal(i.tanggal)}</td>
                <td className="py-1.5 pr-3">{i.kategori === "bagi_hasil_bank" ? "Bagi hasil rekening bank" : "Pendapatan lain"}{i.keterangan && <span className="text-muted"> · {i.keterangan}</span>}</td>
                <td className="py-1.5 pr-3 text-right tabular-nums">{formatRupiah(i.nominal)}</td>
                <td className="py-1.5 text-right">{writer && <ActionForm action={deleteIncome} submitLabel="Hapus" variant="danger" confirmText="Hapus pendapatan ini?"><input type="hidden" name="id" value={i.id} /></ActionForm>}</td>
              </tr>
            ))}
          </tbody></table>
        )}
      </Section>
    </>
  );
}
