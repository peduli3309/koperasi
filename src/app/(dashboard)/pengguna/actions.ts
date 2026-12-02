"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/auth/session";
import { ALL_ROLES, type Role } from "@/lib/auth/roles";

export type ActionResult = { ok: boolean; message: string };

const isRole = (v: unknown): v is Role => ALL_ROLES.includes(v as Role);

export async function createUser(_prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  await requireProfile(["super_admin"]);
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  const nama = String(fd.get("nama") ?? "").trim();
  const password = String(fd.get("password") ?? "");
  const role = fd.get("role");

  if (!email.includes("@") || !nama) return { ok: false, message: "Isi nama dan email yang valid." };
  if (!isRole(role)) return { ok: false, message: "Pilih peran." };
  if (password.length < 8) return { ok: false, message: "Kata sandi minimal 8 karakter." };

  const admin = createAdminClient();
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error || !data.user) return { ok: false, message: error?.message ?? "Gagal membuat akun." };

  // Profil ditulis dengan sesi Super Admin sehingga RLS tetap berlaku.
  const supabase = await createClient();
  const { error: pe } = await supabase.from("profiles").insert({ id: data.user.id, nama, role });
  if (pe) {
    await admin.auth.admin.deleteUser(data.user.id);
    return { ok: false, message: `Gagal menyimpan profil: ${pe.message}` };
  }
  revalidatePath("/pengguna");
  return { ok: true, message: `Akun ${email} berhasil dibuat.` };
}

export async function updateUser(id: string, patch: { role?: Role; is_active?: boolean }): Promise<ActionResult> {
  const me = await requireProfile(["super_admin"]);
  if (patch.role !== undefined && !isRole(patch.role)) return { ok: false, message: "Peran tidak valid." };

  const supabase = await createClient();
  const { data: target } = await supabase.from("profiles").select("role,is_active").eq("id", id).maybeSingle();
  if (!target) return { ok: false, message: "Pengguna tidak ditemukan." };

  const losesAdmin =
    target.role === "super_admin" &&
    ((patch.role !== undefined && patch.role !== "super_admin") || patch.is_active === false);
  if (losesAdmin) {
    if (id === me.id) return { ok: false, message: "Anda tidak dapat menurunkan atau menonaktifkan akun sendiri." };
    const { count } = await supabase
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("role", "super_admin")
      .eq("is_active", true)
      .neq("id", id);
    if (!count) return { ok: false, message: "Harus tersisa minimal satu Super Admin aktif." };
  }
  if (id === me.id && patch.is_active === false) return { ok: false, message: "Anda tidak dapat menonaktifkan akun sendiri." };

  const { error } = await supabase.from("profiles").update(patch).eq("id", id);
  if (error) return { ok: false, message: error.message };
  revalidatePath("/pengguna");
  return { ok: true, message: "Perubahan disimpan." };
}

export async function resetPassword(id: string, password: string): Promise<ActionResult> {
  await requireProfile(["super_admin"]);
  if (password.length < 8) return { ok: false, message: "Kata sandi minimal 8 karakter." };
  const { error } = await createAdminClient().auth.admin.updateUserById(id, { password });
  return error ? { ok: false, message: error.message } : { ok: true, message: "Kata sandi diperbarui." };
}
