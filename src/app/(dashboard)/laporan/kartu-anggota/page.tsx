import { requireProfile } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { formatRupiah, formatTanggal, NAMA_BULAN } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { PrintButton } from "@/components/print-button";
import { JENIS_LABEL } from "@/features/simpanan/labels";

type Tx = { tanggal: string; tahun: number; jenis: string; periode_bulan: number | null; nominal: number };
type Pay = { loan_id: string; tanggal: string; jenis: string; periode_bulan: number | null; pokok_dibayar: number; jasa_dibayar: number; pinalti_jasa: number };
type Loan = { id: string; sumber: string; tanggal_mulai: string; pokok: number; tenor_bulan: number; angsuran_pokok: number; jasa_bulanan: number; bulan_terbayar: number; sisa_pokok: number; status: string };
type Bon = { id: string; nominal: number; tanggal_pinjam: string; tanggal_jatuh_tempo: string; sisa: number; status: string };
type BonPay = { bon_id: string; tanggal: string; pokok_dibayar: number; jasa_dibayar: number };
type Due = { jenis: string; tahun: number; periode_bulan: number | null; nominal: number; lunas: boolean };

const Sec = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="mb-10"><h2 className="font-display mb-3 border-b border-line pb-2 text-lg font-semibold">{title}</h2>{children}</section>
);

export default async function KartuAnggotaPage({ searchParams }: { searchParams: Promise<{ member?: string }> }) {
  await requireProfile();
  const { member = "" } = await searchParams;
  const supabase = await createClient();
  const { data: mem } = await supabase.from("members").select("id,nip,nama,status,tanggal_bergabung,tanggal_keluar").order("nama");
  const members = (mem ?? []) as { id: string; nip: string; nama: string; status: string; tanggal_bergabung: string; tanggal_keluar: string | null }[];
  const m = members.find((x) => x.id === member);

  const picker = (
    <form className="mb-6 flex flex-wrap items-end gap-2 print:hidden" role="search">
      <div><label className="label" htmlFor="km">Anggota</label>
        <select id="km" name="member" defaultValue={member} className="input w-auto min-w-64"><option value="">Pilih anggota</option>
          {members.map((x) => <option key={x.id} value={x.id}>{x.nama} ({x.nip}){x.status === "keluar" ? " — keluar" : ""}</option>)}</select></div>
      <button className="btn-quiet">Tampilkan</button>
    </form>
  );
  if (!m) return (<><PageHeader title="Kartu anggota" description="Riwayat lengkap satu anggota." />{picker}</>);

  const [opening, txs, loansRes, bonsRes, duesRes] = await Promise.all([
    supabase.from("member_opening_capital").select("tahun,modal_awal").eq("member_id", m.id).order("tahun"),
    supabase.from("capital_transactions").select("tanggal,tahun,jenis,periode_bulan,nominal").eq("member_id", m.id).order("tanggal").order("created_at"),
    supabase.from("v_loans").select("id,sumber,tanggal_mulai,pokok,tenor_bulan,angsuran_pokok,jasa_bulanan,bulan_terbayar,sisa_pokok,status").eq("member_id", m.id).order("tanggal_mulai"),
    supabase.from("v_bons").select("id,nominal,tanggal_pinjam,tanggal_jatuh_tempo,sisa,status").eq("member_id", m.id).order("tanggal_pinjam"),
    supabase.from("v_member_dues").select("jenis,tahun,periode_bulan,nominal,lunas").eq("member_id", m.id).order("tahun").order("periode_bulan", { nullsFirst: true }),
  ]);
  const open = (opening.data ?? []) as { tahun: number; modal_awal: number }[];
  const tx = (txs.data ?? []) as Tx[], loans = (loansRes.data ?? []) as Loan[], bons = (bonsRes.data ?? []) as Bon[], dues = (duesRes.data ?? []) as Due[];
  const loanIds = loans.map((l) => l.id), bonIds = bons.map((b) => b.id);
  const [payRes, bpRes] = await Promise.all([
    loanIds.length ? supabase.from("loan_payments").select("loan_id,tanggal,jenis,periode_bulan,pokok_dibayar,jasa_dibayar,pinalti_jasa").in("loan_id", loanIds).order("tanggal") : Promise.resolve({ data: [] }),
    bonIds.length ? supabase.from("bon_payments").select("bon_id,tanggal,pokok_dibayar,jasa_dibayar").in("bon_id", bonIds).order("tanggal") : Promise.resolve({ data: [] }),
  ]);
  const pays = (payRes.data ?? []) as Pay[], bpays = (bpRes.data ?? []) as BonPay[];

  const years = [...new Set([...open.map((o) => Number(o.tahun)), ...tx.map((t) => Number(t.tahun))])].sort();
  const outflow = ["pengambilan_modal", "pengembalian_anggota_keluar"];

  return (
    <>
      <PageHeader title={`Kartu anggota · ${m.nama}`} description={`NIP ${m.nip} · bergabung ${formatTanggal(m.tanggal_bergabung)}${m.tanggal_keluar ? ` · keluar ${formatTanggal(m.tanggal_keluar)}` : ""}`} action={<PrintButton />} />
      {picker}

      <Sec title="Modal (simpanan)">
        {years.length === 0 ? <p className="text-sm text-muted">Belum ada data modal.</p> : years.map((y) => {
          let saldo = Number(open.find((o) => Number(o.tahun) === y)?.modal_awal ?? 0);
          const lines = tx.filter((t) => Number(t.tahun) === y);
          return (
            <div key={y} className="mb-5 max-w-3xl">
              <p className="mb-1 font-medium">Tahun {y}</p>
              <table className="w-full text-sm"><tbody>
                <tr className="border-b border-line"><td className="py-1 pr-3" /><td className="py-1 pr-3">Modal awal</td><td /><td className="py-1 text-right tabular-nums">{formatRupiah(saldo)}</td></tr>
                {lines.map((t, i) => { const out = outflow.includes(t.jenis); saldo += out ? -Number(t.nominal) : Number(t.nominal);
                  return (<tr key={i} className="border-b border-line"><td className="py-1 pr-3 whitespace-nowrap">{formatTanggal(t.tanggal)}</td>
                    <td className="py-1 pr-3">{JENIS_LABEL[t.jenis]}{t.periode_bulan ? ` ${NAMA_BULAN[t.periode_bulan - 1]}` : ""}</td>
                    <td className={`py-1 pr-3 text-right tabular-nums ${out ? "text-danger" : ""}`}>{out ? "−" : "+"}{formatRupiah(t.nominal)}</td><td className="py-1 text-right tabular-nums">{formatRupiah(saldo)}</td></tr>); })}
              </tbody></table>
              <p className="mt-1 text-right text-sm font-medium">Modal sebelum SHU: <span className="tabular-nums">{formatRupiah(saldo)}</span></p>
            </div>
          );
        })}
      </Sec>

      <Sec title="Pinjaman">
        {loans.length === 0 ? <p className="text-sm text-muted">Tidak ada pinjaman.</p> : loans.map((l) => (
          <div key={l.id} className="mb-6 max-w-3xl">
            <p className="font-medium">{l.sumber === "migrasi" ? "Pinjaman saldo awal" : `Pinjaman ${formatTanggal(l.tanggal_mulai)}`} · {formatRupiah(l.pokok)} · {l.tenor_bulan} bulan · {l.status === "lunas" ? <span className="text-ok">lunas</span> : `sisa pokok ${formatRupiah(l.sisa_pokok)}`}</p>
            <p className="mb-1 text-sm text-muted">Angsuran pokok {formatRupiah(l.angsuran_pokok)} + jasa {formatRupiah(l.jasa_bulanan)} · terbayar {l.bulan_terbayar} bulan</p>
            <table className="w-full text-sm"><tbody>
              {pays.filter((p) => p.loan_id === l.id).map((p, i) => (
                <tr key={i} className="border-b border-line"><td className="py-1 pr-3 whitespace-nowrap">{formatTanggal(p.tanggal)}</td>
                  <td className="py-1 pr-3">{p.jenis === "pelunasan" ? "Pelunasan" : `Angsuran ${p.periode_bulan ? NAMA_BULAN[p.periode_bulan - 1] : ""}`}{Number(p.pinalti_jasa) > 0 && ` (+ pinalti ${formatRupiah(p.pinalti_jasa)})`}</td>
                  <td className="py-1 text-right tabular-nums">{formatRupiah(Number(p.pokok_dibayar) + Number(p.jasa_dibayar) + Number(p.pinalti_jasa))}</td></tr>))}
            </tbody></table>
          </div>
        ))}
      </Sec>

      <Sec title="Bon">
        {bons.length === 0 ? <p className="text-sm text-muted">Tidak ada bon.</p> : bons.map((b) => (
          <div key={b.id} className="mb-4 max-w-3xl">
            <p className="font-medium">{formatTanggal(b.tanggal_pinjam)} · {formatRupiah(b.nominal)} · jatuh tempo {formatTanggal(b.tanggal_jatuh_tempo)} · {b.status === "lunas" ? <span className="text-ok">lunas</span> : b.status === "dikonversi" ? "dikonversi ke pinjaman" : `sisa ${formatRupiah(b.sisa)}`}</p>
            {bpays.filter((p) => p.bon_id === b.id).map((p, i) => <p key={i} className="text-sm text-muted">{formatTanggal(p.tanggal)} · dibayar {formatRupiah(p.pokok_dibayar)}{Number(p.jasa_dibayar) > 0 && ` + jasa ${formatRupiah(p.jasa_dibayar)}`}</p>)}
          </div>
        ))}
      </Sec>

      {dues.length > 0 && (
        <Sec title="Tagihan setoran awal">
          <table className="w-full max-w-md text-sm"><tbody>{dues.map((d, i) => (
            <tr key={i} className="border-b border-line"><td className="py-1 pr-3">{d.jenis === "simpanan_pokok" ? "Simpanan pokok" : `Simpanan wajib ${d.periode_bulan ? NAMA_BULAN[d.periode_bulan - 1] : ""} ${d.tahun}`}</td>
              <td className="py-1 pr-3 text-right tabular-nums">{formatRupiah(d.nominal)}</td><td className="py-1">{d.lunas ? <span className="text-ok">lunas</span> : <span className="text-danger">belum</span>}</td></tr>))}</tbody></table>
        </Sec>
      )}
    </>
  );
}
