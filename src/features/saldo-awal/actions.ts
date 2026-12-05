"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/auth/session";
import { dbFail, fail, int, isDate, ok, str, type ActionResult } from "@/lib/action-result";

const done = (msg: string) => { revalidatePath("/saldo-awal"); return ok(msg); };

async function tahunMulai() {
  const supabase = await createClient();
  const { data } = await supabase.from("initial_setup").select("tahun_mulai").maybeSingle();
  return { supabase, tahun: (data?.tahun_mulai ?? null) as number | null };
}

export async function saveInitialSetup(fd: FormData): Promise<ActionResult> {
  await requireProfile(["bendahara", "super_admin"]);
  const tahun = int(fd.get("tahun_mulai")), kas = int(fd.get("kas_tunai_awal")), sosial = int(fd.get("dana_sosial_awal"));
  const hShu = int(fd.get("hutang_shu_awal")), hPeng = int(fd.get("hutang_pengurus_awal"));
  const selisih = int(fd.get("selisih_awal")), catatan = str(fd.get("selisih_awal_catatan"));
  if (!(tahun >= 2000 && tahun <= 2100)) return fail("Tahun mulai tidak valid.");
  if (![kas, sosial, hShu, hPeng].every((v) => v >= 0)) return fail("Kas, dana sosial, dan hutang SHU harus berupa angka 0 atau lebih.");
  const sel = Number.isNaN(selisih) ? 0 : selisih;
  if (sel !== 0 && !catatan) return fail("Isi catatan penjelasan untuk selisih saldo awal.");
  const supabase = await createClient();
  const { data: fy } = await supabase.from("fiscal_years").select("tahun").limit(1).maybeSingle();
  const { data: cur } = await supabase.from("initial_setup").select("tahun_mulai").maybeSingle();
  if (fy && cur && Number(cur.tahun_mulai) !== tahun) return fail("Tahun buku pertama tidak dapat diubah setelah tahun buku dibuka.");
  const { error } = await supabase.from("initial_setup").upsert({
    id: 1, tahun_mulai: tahun, kas_tunai_awal: kas, dana_sosial_awal: sosial,
    hutang_shu_awal: Number.isNaN(hShu) ? 0 : hShu, hutang_pengurus_awal: Number.isNaN(hPeng) ? 0 : hPeng,
    selisih_awal: sel, selisih_awal_catatan: sel === 0 ? null : catatan,
  });
  return error ? dbFail(error) : done("Pengaturan awal disimpan.");
}

export async function saveOpeningCapital(fd: FormData): Promise<ActionResult> {
  await requireProfile(["bendahara", "super_admin"]);
  const { supabase, tahun } = await tahunMulai();
  if (!tahun) return fail("Simpan pengaturan awal (langkah 1) terlebih dahulu.");
  const rows: { tahun: number; member_id: string; modal_awal: number; sumber: string }[] = [];
  for (const [key, value] of fd.entries()) {
    if (!key.startsWith("modal_")) continue;
    const n = int(value as string);
    if (value === "") continue;
    if (!(n >= 0)) return fail("Modal awal harus berupa angka 0 atau lebih.");
    rows.push({ tahun, member_id: key.slice(6), modal_awal: n, sumber: "migrasi" });
  }
  if (rows.length === 0) return fail("Belum ada modal yang diisi.");
  const { error } = await supabase.from("member_opening_capital").upsert(rows, { onConflict: "tahun,member_id" });
  return error ? dbFail(error) : done(`Modal awal ${rows.length} anggota disimpan.`);
}

export async function addMigratedLoan(fd: FormData): Promise<ActionResult> {
  await requireProfile(["bendahara", "super_admin"]);
  const { supabase, tahun } = await tahunMulai();
  if (!tahun) return fail("Simpan pengaturan awal (langkah 1) terlebih dahulu.");
  const member = str(fd.get("member_id")), sisaBulan = int(fd.get("sisa_bulan"));
  const angsuran = int(fd.get("angsuran_pokok")), jasa = int(fd.get("jasa_bulanan"));
  if (!member) return fail("Pilih anggota.");
  if (!(sisaBulan >= 1 && sisaBulan <= 120)) return fail("Sisa bulan harus 1–120.");
  if (!(angsuran > 0) || !(jasa >= 0)) return fail("Angsuran pokok harus lebih dari 0 dan jasa tidak boleh negatif.");
  const { error } = await supabase.from("loans").insert({
    member_id: member, sumber: "migrasi", tanggal_mulai: `${tahun - 1}-12-31`,
    pokok: sisaBulan * angsuran, tenor_bulan: sisaBulan, angsuran_pokok: angsuran, jasa_bulanan: jasa, catatan: "Saldo awal",
  });
  return error ? dbFail(error) : done("Pinjaman berjalan ditambahkan.");
}

export async function deleteMigratedLoan(fd: FormData): Promise<ActionResult> {
  await requireProfile(["bendahara", "super_admin"]);
  const supabase = await createClient();
  const { error } = await supabase.from("loans").delete().eq("id", str(fd.get("id"))).eq("sumber", "migrasi");
  return error ? dbFail(error) : done("Pinjaman dihapus.");
}

export async function addMigratedBon(fd: FormData): Promise<ActionResult> {
  await requireProfile(["bendahara", "super_admin"]);
  const { supabase, tahun } = await tahunMulai();
  if (!tahun) return fail("Simpan pengaturan awal (langkah 1) terlebih dahulu.");
  const member = str(fd.get("member_id")), nominal = int(fd.get("nominal")), jasa = int(fd.get("biaya_jasa"));
  const pinjam = str(fd.get("tanggal_pinjam")), tempo = str(fd.get("tanggal_jatuh_tempo"));
  if (!member) return fail("Pilih anggota.");
  if (!(nominal > 0) || !(jasa >= 0)) return fail("Nominal harus lebih dari 0.");
  if (!isDate(pinjam) || !isDate(tempo) || tempo < pinjam) return fail("Tanggal pinjam/jatuh tempo tidak valid.");
  const { error } = await supabase.from("bons").insert({
    member_id: member, nominal, tanggal_pinjam: pinjam, tanggal_jatuh_tempo: tempo, biaya_jasa: jasa, is_migrasi: true, catatan: "Saldo awal",
  });
  return error ? dbFail(error) : done("Bon aktif ditambahkan.");
}

export async function deleteMigratedBon(fd: FormData): Promise<ActionResult> {
  await requireProfile(["bendahara", "super_admin"]);
  const supabase = await createClient();
  const { error } = await supabase.from("bons").delete().eq("id", str(fd.get("id"))).eq("is_migrasi", true);
  return error ? dbFail(error) : done("Bon dihapus.");
}

export async function lockInitialSetup(): Promise<ActionResult> {
  await requireProfile(["bendahara", "super_admin"]);
  const supabase = await createClient();
  const { error } = await supabase.rpc("rpc_lock_initial_setup");
  return error ? fail(error.message) : done("Data awal dikunci. Tahun buku pertama telah dibuka.");
}

/** Hanya Super Admin: buka kunci data awal untuk koreksi (alasan wajib, tercatat di audit log). */
export async function unlockInitialSetup(fd: FormData): Promise<ActionResult> {
  await requireProfile(["super_admin"]);
  const { error } = await (await createClient()).rpc("rpc_unlock_initial_setup", { p_alasan: str(fd.get("alasan")) });
  return error ? fail(error.message) : done("Kunci data awal dibuka. Koreksi angka, lalu kunci kembali.");
}
