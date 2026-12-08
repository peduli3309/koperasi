"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/auth/session";
import { dbFail, fail, int, isDate, ok, str, type ActionResult } from "@/lib/action-result";
import { formatRupiah, NAMA_BULAN } from "@/lib/format";

const done = (m: string, id?: string) => {
  revalidatePath("/pinjaman");
  if (id) revalidatePath(`/pinjaman/${id}`);
  return ok(m);
};

export async function createLoan(fd: FormData): Promise<ActionResult> {
  await requireProfile(["bendahara"]);
  const member = str(fd.get("member_id")), pokok = int(fd.get("pokok")), tenor = int(fd.get("tenor")), tanggal = str(fd.get("tanggal_mulai"));
  if (!member) return fail("Pilih anggota.");
  if (!(pokok > 0)) return fail("Pokok pinjaman harus lebih dari 0.");
  if (!(tenor >= 1)) return fail("Isi tenor (bulan).");
  if (!isDate(tanggal)) return fail("Tanggal mulai tidak valid.");
  const supabase = await createClient();
  const { data: id, error } = await supabase.rpc("rpc_create_loan", { p_member: member, p_pokok: pokok, p_tenor: tenor, p_tanggal: tanggal, p_catatan: null });
  if (error) return fail(error.message);
  const { data: l } = await supabase.from("v_loans").select("angsuran_pokok,jasa_bulanan").eq("id", id).maybeSingle();
  return done(
    l ? `Pinjaman dicatat: ${formatRupiah(l.angsuran_pokok)} pokok + ${formatRupiah(l.jasa_bulanan)} jasa per bulan selama ${tenor} bulan.` : "Pinjaman dicatat.",
    id ? String(id) : undefined
  );
}

/** Angsuran bulanan massal. Nominal dihitung server dari data pinjaman (angsuran terakhir = sisa pokok). */
export async function catatAngsuranBulanan(fd: FormData): Promise<ActionResult> {
  await requireProfile(["bendahara"]);
  const tahun = int(fd.get("tahun")), bulan = int(fd.get("bulan")), tanggal = str(fd.get("tanggal"));
  const ids = fd.getAll("loan_ids").map(String).filter(Boolean);
  if (!(bulan >= 1 && bulan <= 12)) return fail("Bulan tidak valid.");
  if (!isDate(tanggal) || Number(tanggal.slice(0, 4)) !== tahun) return fail(`Tanggal harus berada di tahun ${tahun}.`);
  if (ids.length === 0) return fail("Pilih minimal satu pinjaman.");

  const supabase = await createClient();
  const first = `${tahun}-${String(bulan).padStart(2, "0")}-01`;
  const { data } = await supabase.from("v_loans").select("id,tanggal_mulai,status,sisa_bulan,sisa_pokok,angsuran_pokok,jasa_bulanan").in("id", ids);
  const loans = ((data ?? []) as { id: string; tanggal_mulai: string; status: string; sisa_bulan: number; sisa_pokok: number; angsuran_pokok: number; jasa_bulanan: number }[])
    .filter((l) => l.status === "berjalan" && l.tanggal_mulai < first);
  if (loans.length !== ids.length) return fail("Sebagian pinjaman sudah lunas atau baru dimulai bulan ini. Muat ulang halaman.");

  const rows = loans.map((l) => ({
    loan_id: l.id, tanggal, jenis: "angsuran", periode_bulan: bulan,
    pokok_dibayar: l.sisa_bulan <= 1 ? Number(l.sisa_pokok) : Math.min(Number(l.angsuran_pokok), Number(l.sisa_pokok)),
    jasa_dibayar: Number(l.jasa_bulanan),
  }));
  const { error } = await supabase.from("loan_payments").insert(rows);
  if (error) return error.code === "23505" ? fail("Sebagian angsuran bulan ini sudah tercatat. Muat ulang halaman.") : dbFail(error);
  const total = rows.reduce((a, r) => a + r.pokok_dibayar + r.jasa_dibayar, 0);
  return done(`${rows.length} angsuran ${NAMA_BULAN[bulan - 1]} ${tahun} dicatat, total ${formatRupiah(total)}.`);
}

export async function pelunasanPinjaman(fd: FormData): Promise<ActionResult> {
  await requireProfile(["bendahara"]);
  const loan = str(fd.get("loan_id")), tanggal = str(fd.get("tanggal"));
  const manual = str(fd.get("pinalti_nominal")), nilai = str(fd.get("nilai"));
  if (!isDate(tanggal)) return fail("Tanggal pelunasan tidak valid.");
  if (manual !== "" && !(Number(manual) >= 0)) return fail("Nominal pinalti tidak valid.");
  if (nilai !== "" && !(Number(nilai) >= 0)) return fail("Nilai pinalti tidak valid.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("rpc_pelunasan_pinjaman", {
    p_loan: loan, p_tanggal: tanggal,
    p_nilai: manual !== "" || nilai === "" ? null : Number(nilai),
    p_pinalti_nominal: manual === "" ? null : Number(manual),
  });
  if (error) return fail(error.message);
  revalidatePath("/pinjaman/pelunasan");
  revalidatePath("/dashboard");
  return done("Pelunasan dicatat. Pinalti masuk pos Bagi Hasil Pelunasan Pinjaman.", loan);
}

/** Perbarui/perbesar pinjaman: tutup pinjaman lama (+pinalti), lunasi bon aktif, buat pinjaman baru — atomik. */
export async function perbaruiPinjaman(fd: FormData): Promise<ActionResult> {
  await requireProfile(["bendahara"]);
  const member = str(fd.get("member_id")), pokok = int(fd.get("pokok_baru")), tenor = int(fd.get("tenor")), tanggal = str(fd.get("tanggal"));
  const manual = str(fd.get("pinalti_nominal"));
  if (!member) return fail("Pilih anggota.");
  if (!(pokok > 0)) return fail("Pokok pinjaman baru harus lebih dari 0.");
  if (!(tenor >= 1)) return fail("Isi tenor (bulan).");
  if (!isDate(tanggal)) return fail("Tanggal tidak valid.");
  if (manual !== "" && !(Number(manual) >= 0)) return fail("Nominal pinalti tidak valid.");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("rpc_refinance_loan", {
    p_member: member, p_pokok_baru: pokok, p_tenor: tenor, p_tanggal: tanggal, p_override: manual === "" ? null : Number(manual),
  });
  if (error) return fail(error.message);
  revalidatePath("/bon");
  revalidatePath("/dashboard");
  return done(`Pinjaman diperbarui. Dana diterima anggota ${formatRupiah(Number(data.dana_diterima))} (pokok baru ${formatRupiah(pokok)} − sisa pokok ${formatRupiah(Number(data.sisa_pokok_lama))} − pinalti ${formatRupiah(Number(data.pinalti))} − bon ${formatRupiah(Number(data.bon_pokok) + Number(data.bon_jasa))}).`, data.loan_id);
}

export async function deletePayment(fd: FormData): Promise<ActionResult> {
  await requireProfile(["bendahara"]);
  const supabase = await createClient();
  const { error } = await supabase.from("loan_payments").delete().eq("id", str(fd.get("id")));
  return error ? dbFail(error) : done("Pembayaran dihapus.", str(fd.get("loan_id")));
}

export async function deleteLoan(fd: FormData): Promise<ActionResult> {
  await requireProfile(["bendahara"]);
  const supabase = await createClient();
  const { error } = await supabase.from("loans").delete().eq("id", str(fd.get("id"))).neq("sumber", "migrasi");
  return error ? (error.code === "23503" ? fail("Pinjaman sudah memiliki pembayaran. Hapus pembayarannya dulu.") : dbFail(error)) : done("Pinjaman dihapus.");
}
