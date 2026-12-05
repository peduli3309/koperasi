"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/auth/session";
import { fail, int, isDate, ok, str, type ActionResult } from "@/lib/action-result";
import { formatRupiah } from "@/lib/format";

export async function catatRekonsiliasi(fd: FormData): Promise<ActionResult> {
  await requireProfile(["bendahara"]);
  const tanggal = str(fd.get("tanggal")), fisik = int(fd.get("saldo_fisik"));
  if (!isDate(tanggal)) return fail("Tanggal tidak valid.");
  if (Number.isNaN(fisik) || fisik < 0) return fail("Isi saldo fisik/bank.");
  const { data, error } = await (await createClient()).rpc("rpc_catat_rekonsiliasi", { p_tanggal: tanggal, p_fisik: fisik, p_keterangan: str(fd.get("keterangan")) || null });
  if (error) return fail(error.message);
  revalidatePath("/laporan/rekonsiliasi");
  return ok(Number(data.selisih) === 0 ? `Cocok: saldo buku ${formatRupiah(Number(data.saldo_buku))} sama dengan saldo fisik.` : `Rekonsiliasi dicatat dengan selisih ${formatRupiah(Number(data.selisih))}.`);
}
