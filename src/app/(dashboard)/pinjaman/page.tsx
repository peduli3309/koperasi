import Link from "next/link";
import { requireProfile } from "@/lib/auth/session";
import { canWriteTransactions } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";
import { formatRupiah, formatTanggal, NAMA_BULAN, todayJakarta } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { LoanForm } from "./loan-form";
import { AngsuranBatch, type AngsuranRow } from "./angsuran-batch";

type Loan = { id: string; nama: string; nip: string; sumber: string; tanggal_mulai: string; tenor_bulan: number; angsuran_pokok: number; jasa_bulanan: number; sisa_bulan: number; sisa_pokok: number; bulan_terbayar: number; status: string };

const Section = ({ n, title, note, children }: { n: number; title: string; note?: string; children: React.ReactNode }) => (
  <section className="mb-10">
    <h2 className="font-display flex items-baseline gap-3 border-b border-line pb-2 text-lg font-semibold"><span className="text-amber">{n}</span>{title}</h2>
    {note && <p className="mt-2 text-sm text-muted">{note}</p>}
    <div className="mt-3">{children}</div>
  </section>
);
const FILTERS: Record<string, string> = { berjalan: "Berjalan", lunas: "Lunas", semua: "Semua" };

export default async function PinjamanPage({ searchParams }: { searchParams: Promise<{ bulan?: string; f?: string }> }) {
  const me = await requireProfile();
  const writer = canWriteTransactions(me.role);
  const supabase = await createClient();
  const sp = await searchParams;
  const filter = FILTERS[sp.f ?? ""] ? (sp.f as string) : "berjalan";

  const { data: fy } = await supabase.from("fiscal_years").select("tahun,bulan_libur").eq("status", "terbuka").order("tahun", { ascending: false }).limit(1).maybeSingle();
  if (!fy) return (<><PageHeader title="Pinjaman" /><p className="border-l-2 border-amber bg-white px-4 py-3 text-sm">Belum ada tahun buku terbuka. Selesaikan dan kunci data awal di menu Saldo awal terlebih dahulu.</p></>);

  const tahun = Number(fy.tahun), libur: number | null = fy.bulan_libur;
  const today = todayJakarta();
  const bulan = Math.min(12, Math.max(1, Number(sp.bulan) || (Number(today.slice(0, 4)) === tahun ? Number(today.slice(5, 7)) : 1)));
  const mm = String(bulan).padStart(2, "0"), first = `${tahun}-${mm}-01`;
  const lastDay = new Date(Date.UTC(tahun, bulan, 0)).toISOString().slice(0, 10);
  const defTanggal = today.slice(0, 7) === `${tahun}-${mm}` ? today : lastDay;

  const [all, paid, mem, st, scheme] = await Promise.all([
    supabase.from("v_loans").select("id,nama,nip,sumber,tanggal_mulai,tenor_bulan,angsuran_pokok,jasa_bulanan,sisa_bulan,sisa_pokok,bulan_terbayar,status").order("nama"),
    supabase.from("loan_payments").select("loan_id").eq("tahun", tahun).eq("jenis", "angsuran").eq("periode_bulan", bulan),
    supabase.from("members").select("id,nip,nama").eq("status", "aktif").order("nama"),
    supabase.from("app_settings").select("tenor_maks_bulan").maybeSingle(),
    supabase.from("jasa_schemes").select("id").eq("is_active", true).maybeSingle(),
  ]);
  const loans = (all.data ?? []) as Loan[];
  const running = loans.filter((l) => l.status === "berjalan");
  const paidSet = new Set(((paid.data ?? []) as { loan_id: string }[]).map((p) => p.loan_id));
  const eligible = running.filter((l) => l.tanggal_mulai < first);
  const rows: AngsuranRow[] = eligible.map((l) => ({
    id: l.id, nama: l.nama, sisaBulan: l.sisa_bulan, paid: paidSet.has(l.id), jasa: Number(l.jasa_bulanan),
    pokok: l.sisa_bulan <= 1 ? Number(l.sisa_pokok) : Math.min(Number(l.angsuran_pokok), Number(l.sisa_pokok)),
  }));
  const shown = loans.filter((l) => filter === "semua" || l.status === filter);
  const piutang = running.reduce((a, l) => a + Number(l.sisa_pokok), 0);
  const tagihan = rows.reduce((a, r) => a + r.pokok + r.jasa, 0);
  const isLibur = libur === bulan;

  return (
    <>
      <PageHeader title="Pinjaman" description={`Tahun buku ${tahun}`} action={writer ? <div className="flex gap-2"><Link href="/pinjaman/pelunasan" className="btn-quiet">Pelunasan</Link><Link href="/pinjaman/perbarui" className="btn-quiet">Perbarui pinjaman</Link></div> : undefined} />
      <dl className="mb-8 grid max-w-3xl grid-cols-3 gap-4 text-sm">
        <div><dt className="text-muted">Pinjaman berjalan</dt><dd className="font-display text-xl font-semibold">{running.length}</dd></div>
        <div><dt className="text-muted">Total piutang pinjaman</dt><dd className="font-display text-xl font-semibold tabular-nums">{formatRupiah(piutang)}</dd></div>
        <div><dt className="text-muted">Tagihan {NAMA_BULAN[bulan - 1]}</dt><dd className="font-display text-xl font-semibold tabular-nums">{isLibur ? "libur" : formatRupiah(tagihan)}</dd></div>
      </dl>

      {writer && (
        <Section n={1} title="Pinjaman baru" note="Jasa dihitung dari skema aktif dan dibekukan; perubahan skema di kemudian hari tidak memengaruhi pinjaman ini.">
          {!scheme.data ? <p className="text-sm text-danger">Skema jasa pinjaman belum diaktifkan. Minta Super Admin mengaktifkannya di Pengaturan.</p>
            : <LoanForm members={(mem.data ?? []) as { id: string; nama: string; nip: string }[]} tenorMaks={Number(st.data?.tenor_maks_bulan ?? 60)} today={today} />}
        </Section>
      )}

      <Section n={2} title="Angsuran bulanan" note="Pinjaman mulai diangsur sejak bulan setelah tanggal mulai. Angsuran terakhir otomatis melunasi sisa pokok.">
        <form className="mb-4 flex items-end gap-2" role="search">
          <input type="hidden" name="f" value={filter} />
          <div><label className="label" htmlFor="bln">Bulan</label>
            <select id="bln" name="bulan" defaultValue={bulan} className="input w-auto">
              {NAMA_BULAN.map((n, i) => <option key={n} value={i + 1}>{n}{libur === i + 1 ? " (libur)" : ""}</option>)}
            </select></div>
          <button className="btn-quiet">Tampilkan</button>
        </form>
        {isLibur && <p className="mb-3 border-l-2 border-amber bg-white px-4 py-2 text-sm">{NAMA_BULAN[bulan - 1]} adalah bulan libur: tidak ada angsuran dan sisa bulan tidak berkurang.</p>}
        {rows.length === 0 ? <p className="text-sm text-muted">Tidak ada pinjaman yang diangsur pada bulan ini.</p>
          : <AngsuranBatch rows={rows} tahun={tahun} bulan={bulan} tanggal={defTanggal} libur={isLibur} editable={writer} />}
      </Section>

      <Section n={3} title="Daftar pinjaman">
        <nav className="mb-3 flex gap-1 text-sm" aria-label="Filter pinjaman">
          {Object.entries(FILTERS).map(([k, v]) => (
            <Link key={k} href={`/pinjaman?f=${k}&bulan=${bulan}`} aria-current={k === filter ? "page" : undefined}
              className={`border-b-2 px-3 py-1.5 ${k === filter ? "border-amber font-medium" : "border-transparent text-muted hover:text-ink"}`}>{v}</Link>
          ))}
        </nav>
        {shown.length === 0 ? <p className="text-sm text-muted">Tidak ada pinjaman pada filter ini.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b-2 border-ink"><tr>
                <th className="py-2 pr-4 font-medium">Anggota</th><th className="py-2 pr-4 font-medium">Mulai</th>
                <th className="py-2 pr-4 text-right font-medium">Terbayar</th><th className="py-2 pr-4 text-right font-medium">Angsuran/bln</th>
                <th className="py-2 pr-4 text-right font-medium">Sisa pokok</th><th className="py-2 font-medium">Status</th>
              </tr></thead>
              <tbody>
                {shown.map((l) => (
                  <tr key={l.id} className="border-b border-line">
                    <td className="py-2 pr-4"><Link href={`/pinjaman/${l.id}`} className="font-medium underline-offset-4 hover:underline">{l.nama}</Link></td>
                    <td className="py-2 pr-4">{l.sumber === "migrasi" ? "saldo awal" : formatTanggal(l.tanggal_mulai)}</td>
                    <td className="py-2 pr-4 text-right tabular-nums">{l.bulan_terbayar}/{l.tenor_bulan}</td>
                    <td className="py-2 pr-4 text-right tabular-nums">{formatRupiah(Number(l.angsuran_pokok) + Number(l.jasa_bulanan))}</td>
                    <td className="py-2 pr-4 text-right tabular-nums">{formatRupiah(l.sisa_pokok)}</td>
                    <td className="py-2">{l.status === "lunas" ? <span className="text-ok">Lunas</span> : `${l.sisa_bulan} bln lagi`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>
    </>
  );
}
