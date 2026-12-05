"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/auth/session";
import { fail, int, isDate, ok, str, type ActionResult } from "@/lib/action-result";
import { formatRupiah, NAMA_BULAN } from "@/lib/format";

const refresh = () => { ["/potongan-gaji", "/simpanan", "/pinjaman", "/dashboard", "/laporan/buku-kas"].forEach((p) => revalidatePath(p)); };

export async function catatPotonganGaji(fd: FormData): Promise<ActionResult> {
  await requireProfile(["bendahara"]);
  const tahun = int(fd.get("tahun")), bulan = int(fd.get("bulan")), tanggal = str(fd.get("tanggal"));
  const ids = fd.getAll("member_ids").map(String).filter(Boolean);
  const diterimaRaw = str(fd.get("diterima"));
  if (!isDate(tanggal)) return fail("Tanggal tidak valid.");
  if (ids.length === 0) return fail("Pilih minimal satu anggota.");
  const { data, error } = await (await createClient()).rpc("rpc_potongan_gaji", {
    p_tahun: tahun, p_bulan: bulan, p_tanggal: tanggal, p_members: ids,
    p_diterima: diterimaRaw === "" ? null : Number(diterimaRaw), p_catatan: str(fd.get("catatan")) || null,
  });
  if (error) return fail(error.message);
  refresh();
  const sel = data.selisih == null ? "" : Number(data.selisih) === 0 ? " Cocok dengan jumlah diterima." : ` Selisih ${formatRupiah(Number(data.selisih))} dicatat.`;
  return ok(`Potongan gaji ${NAMA_BULAN[bulan - 1]} ${tahun} dicatat: ${data.jumlah_anggota} anggota, total ${formatRupiah(Number(data.total_dihitung))}.${sel}`);
}

export async function batalkanPotongan(fd: FormData): Promise<ActionResult> {
  await requireProfile(["bendahara"]);
  const { error } = await (await createClient()).rpc("rpc_batalkan_potongan", { p_batch: str(fd.get("id")) });
  if (error) return fail(error.message);
  refresh();
  return ok("Potongan gaji dibatalkan; seluruh transaksi di dalamnya dihapus.");
}
