"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/auth/session";
import { dbFail, fail, int, isDate, ok, str, type ActionResult } from "@/lib/action-result";

const done = (m: string, path = "/operasional") => { revalidatePath(path); revalidatePath("/dashboard"); return ok(m); };

export async function createExpense(fd: FormData): Promise<ActionResult> {
  await requireProfile(["bendahara"]);
  const cat = int(fd.get("category_id")), nominal = int(fd.get("nominal")), tanggal = str(fd.get("tanggal"));
  if (!(cat > 0)) return fail("Pilih kategori.");
  if (!(nominal > 0)) return fail("Nominal harus lebih dari 0.");
  if (!isDate(tanggal)) return fail("Tanggal tidak valid.");
  const supabase = await createClient();
  const { data: c } = await supabase.from("expense_categories").select("nama").eq("id", cat).maybeSingle();
  if (c && /santunan|sosial/i.test(c.nama)) return fail("Santunan harus dicatat lewat menu Dana sosial agar saldo dana sosial berkurang dan SHU tidak terpengaruh.");
  const { error } = await supabase.from("expenses").insert({ tanggal, category_id: cat, nominal, keterangan: str(fd.get("keterangan")) || null });
  return error ? dbFail(error) : done("Pengeluaran dicatat.");
}

export async function deleteExpense(fd: FormData): Promise<ActionResult> {
  await requireProfile(["bendahara"]);
  const { error } = await (await createClient()).from("expenses").delete().eq("id", str(fd.get("id")));
  return error ? dbFail(error) : done("Pengeluaran dihapus.");
}

export async function createIncome(fd: FormData): Promise<ActionResult> {
  await requireProfile(["bendahara"]);
  const nominal = int(fd.get("nominal")), tanggal = str(fd.get("tanggal")), kategori = str(fd.get("kategori"));
  if (!["bagi_hasil_bank", "lainnya"].includes(kategori)) return fail("Pilih jenis pendapatan.");
  if (!(nominal > 0)) return fail("Nominal harus lebih dari 0.");
  if (!isDate(tanggal)) return fail("Tanggal tidak valid.");
  const { error } = await (await createClient()).from("other_incomes").insert({ tanggal, kategori, nominal, keterangan: str(fd.get("keterangan")) || null });
  return error ? dbFail(error) : done("Pendapatan dicatat.");
}

export async function deleteIncome(fd: FormData): Promise<ActionResult> {
  await requireProfile(["bendahara"]);
  const { error } = await (await createClient()).from("other_incomes").delete().eq("id", str(fd.get("id")));
  return error ? dbFail(error) : done("Pendapatan dihapus.");
}

export async function addCategory(fd: FormData): Promise<ActionResult> {
  await requireProfile(["bendahara"]);
  const nama = str(fd.get("nama"));
  if (!nama) return fail("Isi nama kategori.");
  const { error } = await (await createClient()).from("expense_categories").insert({ nama });
  return error ? (error.code === "23505" ? fail("Kategori sudah ada.") : dbFail(error)) : done("Kategori ditambahkan.");
}

/** Bunga, admin, SMS, transfer, pajak bank dalam satu isian (atomik). */
export async function catatBankBulanan(fd: FormData): Promise<ActionResult> {
  await requireProfile(["bendahara"]);
  const tanggal = str(fd.get("tanggal"));
  if (!isDate(tanggal)) return fail("Tanggal tidak valid.");
  const v = (k: string) => { const n = int(fd.get(k)); return Number.isNaN(n) ? 0 : n; };
  const { data, error } = await (await createClient()).rpc("rpc_catat_bank_bulanan", {
    p_tanggal: tanggal, p_bunga: v("bunga"), p_admin: v("admin"), p_sms: v("sms"), p_transfer: v("transfer"), p_pajak: v("pajak"),
  });
  return error ? fail(error.message) : done(`${data} catatan bank dibuat.`);
}

export async function createSantunan(fd: FormData): Promise<ActionResult> {
  await requireProfile(["bendahara"]);
  const nominal = int(fd.get("nominal")), tanggal = str(fd.get("tanggal")), member = str(fd.get("member_id"));
  if (!(nominal > 0)) return fail("Nominal harus lebih dari 0.");
  if (!isDate(tanggal)) return fail("Tanggal tidak valid.");
  const { error } = await (await createClient()).from("social_fund_entries").insert({
    tanggal, jenis: "penggunaan", keluar: nominal, masuk: 0, member_id: member || null, keterangan: str(fd.get("keterangan")) || null,
  });
  return error ? dbFail(error) : done("Santunan dicatat.", "/dana-sosial");
}

export async function deleteSantunan(fd: FormData): Promise<ActionResult> {
  await requireProfile(["bendahara"]);
  const { error } = await (await createClient()).from("social_fund_entries").delete().eq("id", Number(str(fd.get("id")))).eq("jenis", "penggunaan");
  return error ? dbFail(error) : done("Santunan dihapus.", "/dana-sosial");
}
