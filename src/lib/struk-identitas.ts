import { createClient } from "@/lib/supabase/client";

export type IdentitasStruk = {
  namaKoperasi: string;
  namaBendahara: string;
};

export async function fetchIdentitasStruk(): Promise<IdentitasStruk> {
  const supabase = createClient();

  const [kopRes, sigRes] = await Promise.all([
    supabase.from("koperasi_profile").select("nama").maybeSingle(),
    supabase
      .from("pengurus_signatories")
      .select("nama")
      .eq("jabatan", "bendahara")
      .eq("is_current", true)
      .maybeSingle(),
  ]);

  const namaKoperasi =
    typeof kopRes.data?.nama === "string" && kopRes.data.nama.trim()
      ? kopRes.data.nama.trim()
      : "Koperasi Pegawai";

  const namaBendahara =
    typeof sigRes.data?.nama === "string" && sigRes.data.nama.trim()
      ? sigRes.data.nama.trim()
      : "Petugas Koperasi";

  return { namaKoperasi, namaBendahara };
}