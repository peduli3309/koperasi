"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/auth/session";
import { dbFail, fail, int, num, ok, str, type ActionResult } from "@/lib/action-result";

const saved = (m = "Pengaturan disimpan.") => { revalidatePath("/pengaturan"); return ok(m); };

async function updateSettings(patch: Record<string, number>): Promise<ActionResult> {
  await requireProfile(["super_admin"]);
  const supabase = await createClient();
  const { error } = await supabase.from("app_settings").update(patch).eq("id", 1);
  return error ? dbFail(error) : saved();
}

export async function saveKoperasi(fd: FormData): Promise<ActionResult> {
  await requireProfile(["super_admin"]);
  const nama = str(fd.get("nama"));
  if (!nama) return fail("Nama koperasi wajib diisi.");
  const supabase = await createClient();
  const { error } = await supabase.from("koperasi_profile").update({
    nama, badan_hukum: str(fd.get("badan_hukum")) || null, alamat: str(fd.get("alamat")) || null,
    telepon: str(fd.get("telepon")) || null, instansi: str(fd.get("instansi")) || null, kota_ttd: str(fd.get("kota_ttd")) || null,
  }).eq("id", 1);
  return error ? dbFail(error) : saved("Profil koperasi disimpan.");
}

const JABATAN = ["pengawas", "ketua", "sekretaris", "bendahara"] as const;

export async function savePengurus(fd: FormData): Promise<ActionResult> {
  await requireProfile(["super_admin"]);
  const supabase = await createClient();
  const { data: current, error: e0 } = await supabase.from("pengurus_signatories").select("id,jabatan").eq("is_current", true);
  if (e0) return dbFail(e0);
  const existing = new Map<string, string>(((current ?? []) as { id: string; jabatan: string }[]).map((r) => [r.jabatan, r.id]));
  for (const j of JABATAN) {
    const nama = str(fd.get(`nama_${j}`)), nip = str(fd.get(`nip_${j}`)) || null;
    if (!nama) return fail(`Nama ${j} wajib diisi (dipakai untuk tanda tangan PDF).`);
    const id = existing.get(j);
    const { error } = id
      ? await supabase.from("pengurus_signatories").update({ nama, nip }).eq("id", id)
      : await supabase.from("pengurus_signatories").insert({ jabatan: j, nama, nip });
    if (error) return dbFail(error);
  }
  return saved("Nama pengurus disimpan.");
}

export async function saveSimpananPokok(fd: FormData): Promise<ActionResult> {
  const v = int(fd.get("simpanan_pokok_nominal"));
  if (!(v >= 0)) return fail("Nominal tidak valid.");
  return updateSettings({ simpanan_pokok_nominal: v });
}

export async function addWajibRate(fd: FormData): Promise<ActionResult> {
  await requireProfile(["super_admin"]);
  const bulan = str(fd.get("berlaku_mulai")), nominal = int(fd.get("nominal"));
  if (!/^\d{4}-\d{2}$/.test(bulan)) return fail("Pilih bulan mulai berlaku.");
  if (!(nominal > 0)) return fail("Nominal harus lebih dari 0.");
  const supabase = await createClient();
  const { error } = await supabase.from("simpanan_wajib_rates").insert({ nominal, berlaku_mulai: `${bulan}-01` });
  return error ? (error.code === "23505" ? fail("Sudah ada tarif untuk bulan tersebut.") : dbFail(error)) : saved("Tarif simpanan wajib ditambahkan.");
}

export async function saveBon(fd: FormData): Promise<ActionResult> {
  const biaya = int(fd.get("biaya_jasa_bon")), hari = int(fd.get("bon_jatuh_tempo_hari"));
  if (!(biaya >= 0)) return fail("Biaya jasa bon tidak valid.");
  if (!(hari >= 1 && hari <= 365)) return fail("Jatuh tempo harus 1–365 hari.");
  return updateSettings({ biaya_jasa_bon: biaya, bon_jatuh_tempo_hari: hari });
}

export async function savePinjaman(fd: FormData): Promise<ActionResult> {
  await requireProfile(["super_admin"]);
  const dasar = str(fd.get("pinalti_dasar"));
  const tenor = int(fd.get("tenor_maks_bulan")), batas = num(fd.get("pinalti_batas_persen"));
  const pb = num(fd.get("pinalti_persen_di_bawah_batas")), pa = num(fd.get("pinalti_persen_di_atas_batas"));
  const kb = num(fd.get("pinalti_kali_di_bawah_batas")), ka = num(fd.get("pinalti_kali_di_atas_batas"));
  if (!["persen_sisa_pokok", "kali_jasa"].includes(dasar)) return fail("Pilih dasar hitung pinalti.");
  if (!(tenor >= 1 && tenor <= 120)) return fail("Tenor maksimal harus 1–120 bulan.");
  if (!(batas >= 0 && batas <= 100)) return fail("Batas persen harus 0–100.");
  if ([pb, pa, kb, ka].some((v) => !(v >= 0))) return fail("Nilai pinalti tidak boleh negatif.");
  const supabase = await createClient();
  const { error } = await supabase.from("app_settings").update({
    pinalti_dasar: dasar, tenor_maks_bulan: tenor, pinalti_batas_persen: batas,
    pinalti_persen_di_bawah_batas: pb, pinalti_persen_di_atas_batas: pa, pinalti_kali_di_bawah_batas: kb, pinalti_kali_di_atas_batas: ka,
  }).eq("id", 1);
  return error ? dbFail(error) : saved();
}

export async function saveShu(fd: FormData): Promise<ActionResult> {
  const p = {
    shu_pct_cadangan: num(fd.get("shu_pct_cadangan")), shu_pct_pengurus: num(fd.get("shu_pct_pengurus")),
    shu_pct_jasa_anggota: num(fd.get("shu_pct_jasa_anggota")), shu_pct_sosial: num(fd.get("shu_pct_sosial")),
    jasa_pct_modal: num(fd.get("jasa_pct_modal")), jasa_pct_partisipasi: num(fd.get("jasa_pct_partisipasi")),
    shu_pembulatan_kelipatan: int(fd.get("shu_pembulatan_kelipatan")), dana_pengurus_pembulatan: int(fd.get("dana_pengurus_pembulatan")),
    upah_bendahara_bulanan: int(fd.get("upah_bendahara_bulanan")),
  };
  if (Object.values(p).some((v) => Number.isNaN(v) || v < 0)) return fail("Semua kolom harus berupa angka 0 atau lebih.");
  const sum = p.shu_pct_cadangan + p.shu_pct_pengurus + p.shu_pct_jasa_anggota + p.shu_pct_sosial;
  if (Math.abs(sum - 100) > 0.001) return fail(`Alokasi SHU harus berjumlah 100% (sekarang ${sum.toFixed(2)}%).`);
  if (Math.abs(p.jasa_pct_modal + p.jasa_pct_partisipasi - 100) > 0.001) return fail("Pembagian dana jasa (modal + partisipasi) harus berjumlah 100%.");
  if (p.shu_pembulatan_kelipatan < 1 || p.dana_pengurus_pembulatan < 1) return fail("Kelipatan pembulatan minimal 1.");
  return updateSettings(p);
}

/** Baris range: "min ; max ; jasa" (max kosong atau "-" = tanpa batas). */
function parseRanges(raw: string): { min: number; max: number | null; jasa: number }[] | string {
  const out: { min: number; max: number | null; jasa: number }[] = [];
  const clean = (s: string) => Number(s.replace(/[^0-9]/g, ""));
  const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  for (const [i, l] of lines.entries()) {
    const [a = "", b = "", c = ""] = l.split(/\t|;|\|/).map((s) => s.trim());
    if (!/\d/.test(a) || !/\d/.test(c)) return `Baris ${i + 1}: isi nominal awal dan jasa per bulan.`;
    out.push({ min: clean(a), max: /\d/.test(b) ? clean(b) : null, jasa: clean(c) });
  }
  return out;
}

export async function createScheme(fd: FormData): Promise<ActionResult> {
  await requireProfile(["super_admin"]);
  const mode = str(fd.get("mode"));
  if (!["persen", "kelipatan", "range"].includes(mode)) return fail("Pilih mode jasa.");
  let ranges: unknown = null;
  if (mode === "persen" && !(num(fd.get("persen_per_bulan")) > 0)) return fail("Isi persentase per bulan (lebih dari 0).");
  if (mode === "kelipatan" && (!(num(fd.get("kelipatan_nominal")) > 0) || !(num(fd.get("jasa_per_kelipatan")) >= 0))) return fail("Isi kelipatan nominal dan jasa per kelipatan.");
  if (mode === "range") {
    const r = parseRanges(str(fd.get("ranges")));
    if (typeof r === "string") return fail(r);
    ranges = r;
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("rpc_create_scheme", {
    p_nama: str(fd.get("nama")), p_mode: mode,
    p_persen: mode === "persen" ? num(fd.get("persen_per_bulan")) : null,
    p_kelipatan: mode === "kelipatan" ? num(fd.get("kelipatan_nominal")) : null,
    p_jasa_kelipatan: mode === "kelipatan" ? num(fd.get("jasa_per_kelipatan")) : null,
    p_ranges: ranges, p_activate: fd.get("activate") === "on",
  });
  if (error) return fail(error.message.includes("conflicting key") ? "Ada rentang nominal yang saling tumpang tindih." : error.message);
  return saved(fd.get("activate") === "on" ? "Skema dibuat dan diaktifkan (berlaku untuk pinjaman baru)." : "Skema dibuat (belum aktif).");
}

export async function activateScheme(fd: FormData): Promise<ActionResult> {
  await requireProfile(["super_admin"]);
  const supabase = await createClient();
  const { error } = await supabase.rpc("rpc_activate_scheme", { p_id: Number(str(fd.get("id"))) });
  return error ? fail(error.message) : saved("Skema diaktifkan. Hanya berlaku untuk pinjaman baru.");
}

export async function deleteScheme(fd: FormData): Promise<ActionResult> {
  await requireProfile(["super_admin"]);
  const supabase = await createClient();
  const { error } = await supabase.from("jasa_schemes").delete().eq("id", Number(str(fd.get("id")))).eq("is_active", false);
  return error ? fail(error.message) : saved("Skema dihapus.");
}

export async function setBulanLibur(fd: FormData): Promise<ActionResult> {
  await requireProfile(["super_admin", "bendahara"]);
  const tahun = int(fd.get("tahun")), raw = str(fd.get("bulan_libur"));
  const bulan = raw === "" ? null : int(raw);
  if (bulan !== null && !(bulan >= 1 && bulan <= 12)) return fail("Bulan tidak valid.");
  const supabase = await createClient();
  const { data, error } = await supabase.from("fiscal_years").update({ bulan_libur: bulan }).eq("tahun", tahun).select("tahun");
  if (error) return fail(error.message);
  if (!data || data.length === 0) return fail("Tahun buku tidak ditemukan atau tidak dapat diubah.");
  return saved(bulan ? "Bulan libur ditetapkan." : "Bulan libur dikosongkan.");
}
