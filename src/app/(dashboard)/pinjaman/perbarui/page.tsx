import Link from "next/link";
import { requireProfile } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { todayJakarta } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { RefinanceForm } from "./refinance-form";

export default async function PerbaruiPinjamanPage({ searchParams }: { searchParams: Promise<{ member?: string }> }) {
  await requireProfile(["bendahara"]);
  const { member = "" } = await searchParams;
  const supabase = await createClient();
  const [loans, bons, mem, st] = await Promise.all([
    supabase.from("v_loans").select("member_id").eq("status", "berjalan"),
    supabase.from("v_bons").select("member_id").in("status", ["aktif", "jatuh_tempo"]),
    supabase.from("members").select("id,nip,nama").eq("status", "aktif").order("nama"),
    supabase.from("app_settings").select("tenor_maks_bulan").maybeSingle(),
  ]);
  const ids = new Set<string>([...((loans.data ?? []) as { member_id: string }[]), ...((bons.data ?? []) as { member_id: string }[])].map((r) => r.member_id));
  const eligible = ((mem.data ?? []) as { id: string; nip: string; nama: string }[]).filter((m) => ids.has(m.id));

  return (
    <>
      <PageHeader title="Perbarui pinjaman" description="Anggota yang masih punya pinjaman atau bon mengambil pinjaman baru. Kewajiban lama dilunasi otomatis dari pinjaman baru."
        action={<Link href="/pinjaman" className="btn-quiet">Kembali</Link>} />
      {eligible.length === 0 ? <p className="text-sm text-muted">Tidak ada anggota dengan pinjaman atau bon aktif.</p>
        : <RefinanceForm members={eligible} today={todayJakarta()} tenorMaks={Number(st.data?.tenor_maks_bulan ?? 60)} initialMember={eligible.some((m) => m.id === member) ? member : ""} />}
      <p className="mt-8 max-w-2xl text-sm text-muted">Setiap bagian dicatat sebagai transaksi terpisah (pelunasan pinjaman lama, pinalti, pelunasan bon, pinjaman baru) sehingga jejak audit sama jelasnya dengan buku kas manual.</p>
    </>
  );
}
