import Link from "next/link";
import { requireProfile } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { formatRupiah, formatTanggal, todayJakarta } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { PelunasanForm } from "../[id]/pelunasan-form";

/* eslint-disable @typescript-eslint/no-explicit-any */
export default async function PelunasanPage({ searchParams }: { searchParams: Promise<{ member?: string }> }) {
  await requireProfile(["bendahara"]);
  const { member = "" } = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase.from("v_loans")
    .select("id,member_id,nama,nip,sumber,tanggal_mulai,tenor_bulan,bulan_terbayar,sisa_bulan,sisa_pokok,angsuran_pokok,jasa_bulanan")
    .eq("status", "berjalan").order("nama");
  const loans = (data ?? []) as any[];
  const people = [...new Map(loans.map((l) => [l.member_id, l])).values()];
  const mine = loans.filter((l) => l.member_id === member);
  const previews = await Promise.all(mine.map((l) => supabase.rpc("rpc_preview_pelunasan", { p_loan: l.id })));
  const { data: bons } = member ? await supabase.from("v_bons").select("sisa,tanggal_jatuh_tempo").eq("member_id", member).in("status", ["aktif", "jatuh_tempo"]) : { data: [] as any[] };
  const bonSisa = ((bons ?? []) as any[]).reduce((a, b) => a + Number(b.sisa), 0);
  const today = todayJakarta();

  return (
    <>
      <PageHeader title="Pelunasan pinjaman" description="Anggota melunasi pinjamannya langsung. Pinalti dihitung sesuai Pengaturan dan dapat disesuaikan."
        action={<Link href="/pinjaman" className="btn-quiet">Kembali</Link>} />
      <form className="mb-8 flex flex-wrap items-end gap-2" role="search">
        <div><label className="label" htmlFor="pm">Anggota yang melunasi</label>
          <select id="pm" name="member" defaultValue={member} className="input w-auto min-w-64"><option value="">Pilih anggota</option>
            {people.map((l) => <option key={l.member_id} value={l.member_id}>{l.nama} ({l.nip})</option>)}</select></div>
        <button className="btn-quiet">Tampilkan</button>
      </form>
      {people.length === 0 && <p className="text-sm text-muted">Tidak ada pinjaman berjalan.</p>}
      {member && mine.length === 0 && <p className="text-sm text-muted">Anggota ini tidak punya pinjaman berjalan.</p>}
      {bonSisa > 0 && <p className="mb-6 border-l-2 border-amber bg-white px-4 py-3 text-sm">Anggota ini juga punya bon belum lunas {formatRupiah(bonSisa)}. Lunasi di menu <Link href="/bon" className="underline underline-offset-4">Bon</Link>, atau gunakan <Link href={`/pinjaman/perbarui?member=${member}`} className="underline underline-offset-4">Perbarui pinjaman</Link> bila ingin pinjaman baru.</p>}

      {mine.map((l, i) => {
        const pv = (previews[i].data?.[0] ?? null) as { dasar: string; satuan: string; nilai_default: number } | null;
        return (
          <section key={l.id} className="mb-10 max-w-3xl">
            <h2 className="font-display mb-1 text-lg font-semibold">{l.sumber === "migrasi" ? "Pinjaman saldo awal" : `Pinjaman ${formatTanggal(l.tanggal_mulai)}`}</h2>
            <p className="mb-4 border-b border-line pb-2 text-sm text-muted">Angsuran {formatRupiah(Number(l.angsuran_pokok) + Number(l.jasa_bulanan))} per bulan · {l.bulan_terbayar} dari {l.tenor_bulan} bulan terbayar · sisa {l.sisa_bulan} bulan</p>
            {pv ? <PelunasanForm loanId={l.id} sisaPokok={Number(l.sisa_pokok)} jasaBulanan={Number(l.jasa_bulanan)} bulanTerbayar={l.bulan_terbayar} tenor={l.tenor_bulan}
              dasar={pv.dasar} satuan={pv.satuan} nilaiDefault={Number(pv.nilai_default)} today={today} /> : <p className="text-sm text-danger">Gagal memuat perhitungan pinalti.</p>}
          </section>
        );
      })}
    </>
  );
}
