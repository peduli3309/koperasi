import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Role } from "./roles";

export type SessionProfile = { id: string; nama: string; role: Role; email: string };

/** Profil pengguna aktif (null jika belum login / profil tidak ada / dinonaktifkan). Di-cache per request. */
export const getSessionProfile = cache(async (): Promise<SessionProfile | null> => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase
    .from("profiles")
    .select("id,nama,role,is_active")
    .eq("id", user.id)
    .maybeSingle();
  if (!data || !data.is_active) return null;
  return { id: data.id, nama: data.nama, role: data.role as Role, email: user.email ?? "" };
});

/** Panggil di awal setiap page / server action yang dilindungi. */
export async function requireProfile(roles?: Role[]): Promise<SessionProfile> {
  const profile = await getSessionProfile();
  if (!profile) redirect("/login");
  if (roles && !roles.includes(profile.role)) redirect("/dashboard?denied=1");
  return profile;
}
