import Link from "next/link";
import { requireProfile } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { formatRupiah, formatTanggal, todayJakarta } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { PelunasanForm } from "../[id]/pelunasan-form";

type Loan = { id: string; member_id: string; nama: string; nip: string; sumber: string; tanggal_mulai: string; sisa_pokok: number; jasa_bulanan: number; angsuran_pokok: number; bulan_terbayar: number; tenor_bulan: number; sisa_bulan: number };
type Prev = { dasar: string; satuan: string; nilai_default: number };

export default async function PelunasanPinjamanPage({ searchParams }: { searchParams: Promise<{ member?: string }> }) {
  await requireProfile(["bendahara"]);
  const { member = "" } = await searchParams;
  const supabase = await createClient();
  const today = todayJakarta();

  const { data } = await supabase.from("v_loans").select("id,member_id,nama,nip,sumber,tanggal_mulai,sisa_pokok,jasa_bulanan,angsuran_pokok,bulan_terbayar,tenor_bulan,sisa_bulan").eq("status", "berjalan").order("nama");
  const loans = (data ?? []) as Loan[];
  const peminjam = [...new Map(loans.map((l) => [l.member_id, l])).values()];
  const pilihan = loans.filter((l) => l.member_id === member);

  const previews = await Promise.all(pilihan.map((l) => supabase.rpc("rpc_preview_pelunasan", { p_loan: l.id })));
  const { data: bons } = member ? await supabase.from("v_bons").select("sisa,tanggal_jatuh_tempo").eq("member_id", member).in("status", ["aktif", "jatuh_tempo"]) : { data: [] };
  const bonRows = (bons ?? []) as { sisa: number; tanggal_jatuh_tempo: string }[];

  return (
    <>
      <PageHeader title="Pelunasan pinjaman" description="Anggota melunasi pinjamannya langsung. Pokok sisa + pinalti sesuai aturan dicatat sebagai satu pelunasan."
        action={<Link href="/pinjaman" className="btn-quiet">Kembali</Link>} />

      <form className="mb-8 flex flex-wrap items-end gap-2" role="search">
        <div><label className="label" htmlFor="pl-m">Anggota yang melunasi</label>
          <select id="pl-m" name="member" defaultValue={member} className="input w-auto min-w-64">
            <option value="">Pilih anggota</option>
            {peminjam.map((l) => <option key={l.member_id} value={l.member_id}>{l.nama} ({l.nip})</option>)}
          </select></div>
        <button className="btn-quiet">Tampilkan</button>
      </form>

      {peminjam.length === 0 && <p className="text-sm text-muted">Tidak ada pinjaman berjalan.</p>}
      {member && pilihan.length === 0 && <p className="text-sm text-muted">Anggota ini tidak punya pinjaman berjalan.</p>}

      {bonRows.length > 0 && (
        <p className="mb-6 max-w-2xl border-l-4 border-amber bg-white px-4 py-2 text-sm">Anggota ini juga punya bon belum lunas ({formatRupiah(bonRows.reduce((a, b) => a + Number(b.sisa), 0))}). Bon dilunasi terpisah di menu <Link href="/bon" className="underline underline-offset-4">Bon</Link>.</p>
      )}

      {pilihan.map((l, i) => {
        const pv = (previews[i].data?.[0] ?? null) as Prev | null;
        return (
          <section key={l.id} className="mb-10 max-w-3xl border border-line bg-white p-5">
            <h2 className="font-display text-lg font-semibold">{l.nama}</h2>
            <p className="mb-4 text-sm text-muted">{l.sumber === "migrasi" ? "Pinjaman saldo awal" : `Pinjaman mulai ${formatTanggal(l.tanggal_mulai)}`} · angsuran {formatRupiah(Number(l.angsuran_pokok) + Number(l.jasa_bulanan))}/bulan · {l.sisa_bulan} bulan lagi</p>
            {pv ? <PelunasanForm loanId={l.id} sisaPokok={Number(l.sisa_pokok)} jasaBulanan={Number(l.jasa_bulanan)} bulanTerbayar={l.bulan_terbayar} tenor={l.tenor_bulan}
              dasar={pv.dasar} satuan={pv.satuan} nilaiDefault={Number(pv.nilai_default)} today={today} />
              : <p className="text-sm text-danger">{previews[i].error?.message ?? "Gagal menghitung pinalti."}</p>}
          </section>
        );
      })}
    </>
  );
}
