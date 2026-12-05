import { requireProfile } from "@/lib/auth/session";
import { MoneyInput } from "@/components/money-input";
import { canWriteTransactions } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";
import { formatRupiah, formatTanggal, NAMA_BULAN, todayJakarta } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { ActionForm } from "@/components/action-form";
import { createCapitalTx, deleteCapitalTx, processMemberExit } from "@/features/simpanan/actions";
import { JENIS_LABEL, JENIS_MANUAL } from "@/features/simpanan/labels";
import { WajibBatch, type WajibRow } from "./wajib-batch";

type Member = { id: string; nip: string; nama: string; tanggal_bergabung: string };
type Cap = { member_id: string; nama: string; status: string; modal_awal: number; simpanan_pokok: number; simpanan_wajib: number; simpanan_sukarela: number; tambahan_modal: number; pengambilan_modal: number; modal_dikembalikan: number; modal_sebelum_shu: number };
type Tx = { id: string; jenis: string; tanggal: string; nominal: number; periode_bulan: number | null; catatan: string | null; members: { nama: string } | null };

const Section = ({ n, title, note, children }: { n: number; title: string; note?: string; children: React.ReactNode }) => (
  <section className="mb-10">
    <h2 className="font-display flex items-baseline gap-3 border-b border-line pb-2 text-lg font-semibold"><span className="text-amber">{n}</span>{title}</h2>
    {note && <p className="mt-2 text-sm text-muted">{note}</p>}
    <div className="mt-3">{children}</div>
  </section>
);

export default async function SimpananPage({ searchParams }: { searchParams: Promise<{ bulan?: string }> }) {
  const me = await requireProfile();
  const writer = canWriteTransactions(me.role);
  const supabase = await createClient();

  const { data: fy } = await supabase.from("fiscal_years").select("tahun,bulan_libur").eq("status", "terbuka").order("tahun", { ascending: false }).limit(1).maybeSingle();
  if (!fy) {
    return (<><PageHeader title="Simpanan" /><p className="border-l-2 border-amber bg-white px-4 py-3 text-sm">Belum ada tahun buku terbuka. Selesaikan dan kunci data awal di menu Saldo awal terlebih dahulu.</p></>);
  }
  const tahun = Number(fy.tahun), libur: number | null = fy.bulan_libur;
  const today = todayJakarta();
  const sp = await searchParams;
  const bulan = Math.min(12, Math.max(1, Number(sp.bulan) || (Number(today.slice(0, 4)) === tahun ? Number(today.slice(5, 7)) : 1)));
  const mm = String(bulan).padStart(2, "0");
  const lastDay = new Date(Date.UTC(tahun, bulan, 0)).toISOString().slice(0, 10);
  const defTanggal = today.slice(0, 7) === `${tahun}-${mm}` ? today : lastDay;

  const [mem, paid, rate, cap, txs, duesRes] = await Promise.all([
    supabase.from("members").select("id,nip,nama,tanggal_bergabung").eq("status", "aktif").order("nama"),
    supabase.from("capital_transactions").select("member_id").eq("tahun", tahun).eq("jenis", "simpanan_wajib").eq("periode_bulan", bulan),
    supabase.from("simpanan_wajib_rates").select("nominal").lte("berlaku_mulai", `${tahun}-${mm}-01`).order("berlaku_mulai", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("v_member_capital").select("*").eq("tahun", tahun).order("nama"),
    supabase.from("capital_transactions").select("id,jenis,tanggal,nominal,periode_bulan,catatan,members(nama)").order("tanggal", { ascending: false }).order("created_at", { ascending: false }).limit(30),
    supabase.from("v_member_dues").select("member_id").eq("tahun", tahun).eq("jenis", "simpanan_wajib").eq("periode_bulan", bulan),
  ]);
  const duesSet = new Set(((duesRes.data ?? []) as { member_id: string }[]).map((d) => d.member_id));
  const members = ((mem.data ?? []) as Member[]).filter((m) => m.tanggal_bergabung <= lastDay || duesSet.has(m.id));
  const paidSet = new Set(((paid.data ?? []) as { member_id: string }[]).map((p) => p.member_id));
  const rows: WajibRow[] = members.map((m) => ({ id: m.id, nama: m.nama, nip: m.nip, paid: paidSet.has(m.id) }));
  const nominal = Number(rate.data?.nominal ?? 0);
  const caps = (cap.data ?? []) as Cap[];
  const recent = (txs.data ?? []) as unknown as Tx[];
  const sum = (f: (c: Cap) => number) => caps.reduce((a, c) => a + f(c), 0);
  const isLibur = libur === bulan;

  const memberSelect = (
    <select name="member_id" required defaultValue="" className="input" aria-label="Anggota">
      <option value="" disabled>Pilih anggota</option>
      {((mem.data ?? []) as Member[]).map((m) => <option key={m.id} value={m.id}>{m.nama} ({m.nip})</option>)}
    </select>
  );

  return (
    <>
      <PageHeader title="Simpanan" description={`Tahun buku ${tahun}`} />

      <Section n={1} title="Setoran simpanan wajib bulanan" note={`Tarif ${formatRupiah(nominal)} per anggota. Anggota yang sudah setor di bulan terpilih tidak bisa dicatat dua kali.`}>
        <form className="mb-4 flex items-end gap-2" role="search">
          <div><label className="label" htmlFor="bln">Bulan</label>
            <select id="bln" name="bulan" defaultValue={bulan} className="input w-auto">
              {NAMA_BULAN.map((n, i) => <option key={n} value={i + 1}>{n}{libur === i + 1 ? " (libur)" : ""}</option>)}
            </select></div>
          <button className="btn-quiet">Tampilkan</button>
        </form>
        {isLibur && <p className="mb-3 border-l-2 border-amber bg-white px-4 py-2 text-sm">{NAMA_BULAN[bulan - 1]} adalah bulan libur: tidak ada potongan simpanan wajib.</p>}
        {!nominal && <p className="mb-3 text-sm text-danger">Tarif simpanan wajib belum diatur di Pengaturan.</p>}
        <WajibBatch rows={rows} tahun={tahun} bulan={bulan} tanggal={defTanggal} nominal={nominal} libur={isLibur} editable={writer && nominal > 0} />
      </Section>

      {writer && (
        <Section n={2} title="Transaksi lain" note="Simpanan pokok anggota baru, simpanan sukarela, tambahan modal, atau pengambilan modal. Kosongkan nominal pada simpanan pokok untuk memakai nominal di Pengaturan.">
          <ActionForm action={createCapitalTx} submitLabel="Catat" resetOnSuccess className="border border-line bg-white p-4">
            <div className="grid gap-4 sm:grid-cols-5">
              <div className="sm:col-span-2"><label className="label">Anggota</label>{memberSelect}</div>
              <div><label className="label" htmlFor="tj">Jenis</label>
                <select id="tj" name="jenis" required defaultValue="" className="input"><option value="" disabled>Pilih</option>
                  {JENIS_MANUAL.map((j) => <option key={j} value={j}>{JENIS_LABEL[j]}</option>)}</select></div>
              <div><label className="label" htmlFor="tt">Tanggal</label><input id="tt" name="tanggal" type="date" defaultValue={today} required className="input" /></div>
              <div><label className="label" htmlFor="tn">Nominal (Rp)</label><MoneyInput id="tn" name="nominal" className="input" /></div>
              <div className="sm:col-span-5"><label className="label" htmlFor="tc">Catatan (opsional)</label><input id="tc" name="catatan" className="input" /></div>
            </div>
          </ActionForm>
        </Section>
      )}

      <Section n={3} title={`Rekap modal anggota ${tahun}`} note="Modal berjalan belum termasuk SHU tahun ini (dibagikan saat Tutup Buku).">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b-2 border-ink"><tr>
              <th className="py-2 pr-4 font-medium">Anggota</th>
              {["Modal awal", "Pokok", "Wajib", "Sukarela + tambahan", "Pengambilan", "Modal berjalan"].map((h) => <th key={h} className="py-2 pl-3 text-right font-medium">{h}</th>)}
            </tr></thead>
            <tbody>
              {caps.map((c) => (
                <tr key={c.member_id} className="border-b border-line">
                  <td className="py-1.5 pr-4">{c.nama}{c.status === "keluar" && <span className="ml-2 text-muted">(keluar)</span>}</td>
                  {[c.modal_awal, c.simpanan_pokok, c.simpanan_wajib, Number(c.simpanan_sukarela) + Number(c.tambahan_modal), Number(c.pengambilan_modal) + Number(c.modal_dikembalikan), c.modal_sebelum_shu]
                    .map((v, i) => <td key={i} className={`py-1.5 pl-3 text-right tabular-nums ${i === 5 ? "font-medium" : ""}`}>{formatRupiah(v)}</td>)}
                </tr>
              ))}
            </tbody>
            <tfoot><tr className="border-t-[3px] border-double border-ink font-medium">
              <td className="pt-2 pr-4">Total</td>
              {[sum((c) => Number(c.modal_awal)), sum((c) => Number(c.simpanan_pokok)), sum((c) => Number(c.simpanan_wajib)), sum((c) => Number(c.simpanan_sukarela) + Number(c.tambahan_modal)), sum((c) => Number(c.pengambilan_modal) + Number(c.modal_dikembalikan)), sum((c) => Number(c.modal_sebelum_shu))]
                .map((v, i) => <td key={i} className="pt-2 pl-3 text-right tabular-nums">{formatRupiah(v)}</td>)}
            </tr></tfoot>
          </table>
        </div>
      </Section>

      <Section n={4} title="Riwayat terbaru" note="30 transaksi simpanan terakhir.">
        {recent.length === 0 ? <p className="text-sm text-muted">Belum ada transaksi.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <tbody>
                {recent.map((t) => (
                  <tr key={t.id} className="border-b border-line">
                    <td className="py-1.5 pr-4 whitespace-nowrap">{formatTanggal(t.tanggal)}</td>
                    <td className="py-1.5 pr-4">{t.members?.nama}</td>
                    <td className="py-1.5 pr-4">{JENIS_LABEL[t.jenis]}{t.jenis === "simpanan_wajib" && t.periode_bulan ? ` · ${NAMA_BULAN[t.periode_bulan - 1]}` : ""}</td>
                    <td className={`py-1.5 pr-4 text-right tabular-nums ${["pengambilan_modal", "pengembalian_anggota_keluar"].includes(t.jenis) ? "text-danger" : ""}`}>{formatRupiah(t.nominal)}</td>
                    <td className="py-1.5 text-right">{writer && t.jenis !== "pengembalian_anggota_keluar" && (
                      <ActionForm action={deleteCapitalTx} submitLabel="Hapus" variant="danger" confirmText="Hapus transaksi ini?"><input type="hidden" name="id" value={t.id} /></ActionForm>)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      {writer && (
        <Section n={5} title="Anggota keluar" note="Seluruh modal (pokok, wajib, sukarela, tambahan) dikembalikan dan simpanan wajib dihitung sampai bulan keluar. Anggota tidak boleh memiliki pinjaman atau bon aktif, dan tidak ikut pembagian SHU tahun ini.">
          <ActionForm action={processMemberExit} submitLabel="Proses anggota keluar" variant="danger" resetOnSuccess
            confirmText="Proses anggota keluar? Modal dikembalikan dan status anggota menjadi keluar. Tindakan ini tidak dapat dibatalkan.">
            <div className="grid max-w-3xl gap-4 sm:grid-cols-3">
              <div><label className="label">Anggota</label>{memberSelect}</div>
              <div><label className="label" htmlFor="ek">Tanggal keluar</label><input id="ek" name="tanggal" type="date" defaultValue={today} required className="input" /></div>
              <div><label className="label" htmlFor="ec">Catatan</label><input id="ec" name="catatan" className="input" /></div>
            </div>
          </ActionForm>
        </Section>
      )}
    </>
  );
}
