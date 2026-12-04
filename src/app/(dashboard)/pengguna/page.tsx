import { requireProfile } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/page-header";
import type { Role } from "@/lib/auth/roles";
import { CreateUserForm } from "./create-user-form";
import { UserRow, type UserRowData } from "./user-row";

export default async function PenggunaPage() {
  const me = await requireProfile(["super_admin"]);
  const supabase = await createClient();

  const [{ data: profiles }, { data: authList }] = await Promise.all([
    supabase.from("profiles").select("id,nama,role,is_active").order("created_at"),
    createAdminClient().auth.admin.listUsers({ page: 1, perPage: 200 }),
  ]);
  const emailById = new Map((authList?.users ?? []).map((u) => [u.id, u.email ?? ""]));

  const rows: UserRowData[] = ((profiles ?? []) as { id: string; nama: string; role: string; is_active: boolean }[]).map((p) => ({
    id: p.id, nama: p.nama, role: p.role as Role, is_active: p.is_active,
    email: emailById.get(p.id) ?? "", isSelf: p.id === me.id,
  }));

  return (
    <>
      <PageHeader title="Pengguna" description="Akun yang dapat masuk ke aplikasi. Pengurus lain (Pengawas, Sekretaris) tidak perlu akun." />
      <section className="mb-10">
        <h2 className="font-display mb-3 text-lg font-semibold">Tambah akun</h2>
        <CreateUserForm />
      </section>
      <section>
        <h2 className="font-display mb-3 text-lg font-semibold">Daftar akun</h2>
        {rows.length === 0 ? (
          <p className="text-sm text-muted">Belum ada akun. Tambahkan akun Bendahara dan Ketua di atas.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="border-b-2 border-ink text-sm">
                <tr><th className="py-2 pr-4 font-medium">Pengguna</th><th className="py-2 pr-4 font-medium">Peran</th><th className="py-2 pr-4 font-medium">Status</th><th className="py-2 font-medium">Tindakan</th></tr>
              </thead>
              <tbody>{rows.map((u) => <UserRow key={u.id} user={u} />)}</tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
