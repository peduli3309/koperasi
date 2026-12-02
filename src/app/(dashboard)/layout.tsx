import { requireProfile } from "@/lib/auth/session";
import { NAV, NAV_GROUPS, ROLE_LABEL } from "@/lib/auth/roles";
import { NavLinks, type NavSection } from "@/components/nav-links";
import { logout } from "../(auth)/login/actions";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const me = await requireProfile();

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
      <aside className="hidden bg-ink p-4 md:block">{sidebar}</aside>
      <details className="bg-ink p-4 md:hidden">
        <summary className="cursor-pointer font-display text-lg font-semibold text-white">Koperasi LPJ — menu</summary>
        <div className="mt-4">{sidebar}</div>
      </details>
      <main className="mx-auto w-full max-w-6xl px-5 py-8 md:px-8">{children}</main>
    </div>
  );
}
