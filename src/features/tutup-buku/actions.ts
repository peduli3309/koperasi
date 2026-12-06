"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/auth/session";
import { fail, int, isDate, ok, str, type ActionResult } from "@/lib/action-result";
import { formatRupiah } from "@/lib/format";

export async function tutupBuku(fd: FormData): Promise<ActionResult> {
  await requireProfile(["bendahara"]);
  const tahun = int(fd.get("tahun"));
  if (str(fd.get("konfirmasi")) !== String(tahun)) return fail(`Ketik ${tahun} pada kolom konfirmasi.`);
  const { data, error } = await (await createClient()).rpc("rpc_tutup_buku", { p_tahun: tahun });
  if (error) return fail(error.message);
  revalidatePath("/", "layout");
  return ok(`Tahun buku ${tahun} ditutup. SHU ${formatRupiah(Number(data.shu_bersih))} dibagikan; tahun buku ${tahun + 1} dibuka dengan modal awal dan kas dari hasil tutup buku.`);
}

export async function bayarShu(fd: FormData): Promise<ActionResult> {
  await requireProfile(["bendahara"]);
  const tanggal = str(fd.get("tanggal")), ids = fd.getAll("ids").map(String).filter(Boolean);
  if (!isDate(tanggal)) return fail("Tanggal pembayaran tidak valid.");
  if (ids.length === 0) return fail("Pilih minimal satu pembayaran.");
  const { data, error } = await (await createClient()).rpc("rpc_bayar_shu", { p_tanggal: tanggal, p_ids: ids });
  if (error) return fail(error.message);
  revalidatePath("/", "layout");
  return ok(`Pembayaran ${formatRupiah(Number(data))} dicatat. Kas berkurang pada ${tanggal}.`);
}

export async function batalkanBayarShu(fd: FormData): Promise<ActionResult> {
  await requireProfile(["bendahara"]);
  const { error } = await (await createClient()).rpc("rpc_batalkan_bayar_shu", { p_id: str(fd.get("id")) });
  if (error) return fail(error.message);
  revalidatePath("/", "layout");
  return ok("Pembayaran dibatalkan; kembali menjadi hutang SHU.");
}
