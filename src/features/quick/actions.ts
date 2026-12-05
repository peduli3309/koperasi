"use server";

import { revalidatePath } from "next/cache";
import { requireProfile } from "@/lib/auth/session";
import { fail, int, str, type ActionResult } from "@/lib/action-result";
import { createBon, bayarBon } from "@/features/bon/actions";
import { createCapitalTx, catatSetoranWajib } from "@/features/simpanan/actions";
import { catatAngsuranBulanan, createLoan } from "@/features/pinjaman/actions";
import { createExpense, createIncome, createSantunan } from "@/features/operasional/actions";

const fdOf = (entries: Record<string, string | string[]>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(entries)) (Array.isArray(v) ? v : [v]).forEach((x) => fd.append(k, x));
  return fd;
};

/** Satu pintu "Catat cepat": meneruskan ke aksi yang sudah ada, sehingga semua validasi & aturan akuntansi sama. */
export async function quickEntry(fd: FormData): Promise<ActionResult> {
  await requireProfile(["bendahara"]);
  const jenis = str(fd.get("jenis")), tanggal = str(fd.get("tanggal"));
  const g = (k: string) => str(fd.get(k));
  const tahun = String(Number(tanggal.slice(0, 4)));
  let r: ActionResult;

  switch (jenis) {
    case "bon_baru":
      r = await createBon(fdOf({ member_id: g("member_id"), nominal: g("nominal"), tanggal_pinjam: tanggal, tanggal_jatuh_tempo: "" })); break;
    case "bayar_bon":
      r = await bayarBon(fdOf({ bon_id: g("bon_id"), tanggal, pokok: g("nominal"), jasa: g("jasa") })); break;
    case "simpanan_wajib":
      r = await catatSetoranWajib(fdOf({ tahun, bulan: g("bulan"), tanggal, member_ids: [g("member_id")] })); break;
    case "simpanan_pokok": case "simpanan_sukarela": case "tambahan_modal": case "pengambilan_modal":
      r = await createCapitalTx(fdOf({ member_id: g("member_id"), jenis, tanggal, nominal: g("nominal"), catatan: g("keterangan") })); break;
    case "angsuran":
      r = await catatAngsuranBulanan(fdOf({ tahun, bulan: g("bulan"), tanggal, loan_ids: [g("loan_id")] })); break;
    case "pinjaman_baru":
      r = await createLoan(fdOf({ member_id: g("member_id"), pokok: g("nominal"), tenor: g("tenor"), tanggal_mulai: tanggal })); break;
    case "pengeluaran":
      r = await createExpense(fdOf({ category_id: g("category_id"), tanggal, nominal: g("nominal"), keterangan: g("keterangan") })); break;
    case "pendapatan":
      r = await createIncome(fdOf({ kategori: g("kategori"), tanggal, nominal: g("nominal"), keterangan: g("keterangan") })); break;
    case "santunan":
      r = await createSantunan(fdOf({ member_id: g("member_id"), tanggal, nominal: g("nominal"), keterangan: g("keterangan") })); break;
    default:
      return fail("Pilih jenis transaksi.");
  }
  if (r.ok) revalidatePath("/", "layout");
  return r;
}
