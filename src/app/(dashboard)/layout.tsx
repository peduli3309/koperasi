import { requireProfile } from "@/lib/auth/session";
import { NAV, NAV_GROUPS, ROLE_LABEL } from "@/lib/auth/roles";
import { NavLinks, type NavSection } from "@/components/nav-links";
import { MobileBar } from "@/components/mobile-bar";
import { QuickEntry, type QuickData } from "@/components/quick-entry";
import { createClient } from "@/lib/supabase/server";
import { todayJakarta } from "@/lib/format";
import { logout } from "../(auth)/login/actions";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const me = await requireProfile();

  let quick: QuickData | null = null;
  if (me.role === "bendahara") {
    const supabase = await createClient();
    const today = todayJakarta();
    const [mem, bons, loans, cats, st, rate, fy] = await Promise.all([
      supabase.from("members").select("id,nama,nip").eq("status", "aktif").order("nama"),
      supabase.from("v_bons").select("id,member_id,sisa,tanggal_jatuh_tempo,biaya_jasa,jasa_dibayar").in("status", ["aktif", "jatuh_tempo"]),
      supabase.from("v_loans").select("id,member_id,angsuran_pokok,jasa_bulanan,sisa_bulan").eq("status", "berjalan"),
      supabase.from("expense_categories").select("id,nama").eq("aktif", true).order("urutan").order("nama"),
      supabase.from("app_settings").select("simpanan_pokok_nominal").maybeSingle(),
      supabase.from("simpanan_wajib_rates").select("nominal").lte("berlaku_mulai", today).order("berlaku_mulai", { ascending: false }).limit(1).maybeSingle(),
      supabase.from("fiscal_years").select("bulan_libur").eq("status", "terbuka").order("tahun", { ascending: false }).limit(1).maybeSingle(),
    ]);
    quick = {
      today,
      members: (mem.data ?? []) as QuickData["members"],
      bons: ((bons.data ?? []) as { id: string; member_id: string; sisa: number; tanggal_jatuh_tempo: string; biaya_jasa: number; jasa_dibayar: number }[]).map((b) => ({
        id: b.id, member_id: b.member_id, sisa: Number(b.sisa), jatuh_tempo: b.tanggal_jatuh_tempo,
        jasaDefault: today > b.tanggal_jatuh_tempo && Number(b.jasa_dibayar) === 0 ? Number(b.biaya_jasa) : 0 })),
      loans: ((loans.data ?? []) as { id: string; member_id: string; angsuran_pokok: number; jasa_bulanan: number; sisa_bulan: number }[]).map((l) => ({
        id: l.id, member_id: l.member_id, angsuran: Number(l.angsuran_pokok) + Number(l.jasa_bulanan), sisa_bulan: l.sisa_bulan })),
      categories: (cats.data ?? []) as QuickData["categories"],
      wajibNominal: Number(rate.data?.nominal ?? 0), pokokNominal: Number(st.data?.simpanan_pokok_nominal ?? 0),
      bulanLibur: (fy.data?.bulan_libur ?? null) as number | null,
    };
  }

  const sections: NavSection[] = NAV_GROUPS.map((g) => ({
    title: g,
    items: NAV.filter((n) => n.group === g && n.roles.includes(me.role)).map(({ href, label, ready }) => ({ href, label, ready })),
  })).filter((s) => s.items.length > 0);

  const sidebar = (
    <div className="flex h-full flex-col justify-between gap-8">
      <div>
        <p className="font-display px-3 pb-4 text-lg font-semibold text-white">Koperasi LPJ</p>
        <NavLinks sections={sections} />
      </div>
      <div className="border-t border-white/15 px-3 pt-4 text-sm text-white">
        <p className="font-medium">{me.nama}</p>
        <p className="text-white/60">{ROLE_LABEL[me.role]}</p>
        <form action={logout} className="mt-3">
          <button className="text-white/80 underline underline-offset-4 hover:text-white">Keluar</button>
        </form>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen md:grid md:grid-cols-[15rem_1fr]">
      <aside className="hidden bg-ink p-4 md:block print:hidden">{sidebar}</aside>
      <details className="bg-ink p-4 md:hidden print:hidden">
        <summary className="cursor-pointer font-display text-lg font-semibold text-white">Koperasi LPJ — menu</summary>
        <div className="mt-4">{sidebar}</div>
      </details>
      <main className={`mx-auto w-full max-w-6xl px-5 py-8 md:px-8 ${me.role === "bendahara" ? "pb-24 md:pb-8" : ""}`}>{children}</main>
      {me.role === "bendahara" && <MobileBar />}
      {quick && <QuickEntry data={quick} />}
    </div>
  );
}
