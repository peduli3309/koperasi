"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/auth/session";
import { dbFail, fail, int, isDate, ok, str, type ActionResult } from "@/lib/action-result";
import { formatRupiah, NAMA_BULAN } from "@/lib/format";
import { JENIS_MANUAL } from "./labels";

const done = (m: string) => { revalidatePath("/simpanan"); return ok(m); };

/** Setoran simpanan wajib massal untuk satu bulan. Nominal diambil dari tarif (bukan dari klien). */
export async function catatSetoranWajib(fd: FormData): Promise<ActionResult> {
  await requireProfile(["bendahara"]);
  const tahun = int(fd.get("tahun")), bulan = int(fd.get("bulan")), tanggal = str(fd.get("tanggal"));
  const ids = fd.getAll("member_ids").map(String).filter(Boolean);
  if (!(bulan >= 1 && bulan <= 12)) return fail("Bulan tidak valid.");
  if (!isDate(tanggal) || Number(tanggal.slice(0, 4)) !== tahun) return fail(`Tanggal setoran harus berada di tahun ${tahun}.`);
  if (ids.length === 0) return fail("Pilih minimal satu anggota.");

  const supabase = await createClient();
  const first = `${tahun}-${String(bulan).padStart(2, "0")}-01`;
  const { data: rate } = await supabase.from("simpanan_wajib_rates").select("nominal").lte("berlaku_mulai", first)
    .order("berlaku_mulai", { ascending: false }).limit(1).maybeSingle();
  if (!rate) return fail("Tarif simpanan wajib belum diatur di Pengaturan.");

  const nominal = Number(rate.nominal);
  const { error } = await supabase.from("capital_transactions").insert(
    ids.map((member_id) => ({ member_id, jenis: "simpanan_wajib", tanggal, periode_bulan: bulan, nominal })),
  );
  if (error) return error.code === "23505" ? fail("Sebagian anggota sudah tercatat untuk bulan ini. Muat ulang halaman.") : dbFail(error);
  return done(`${ids.length} setoran wajib ${NAMA_BULAN[bulan - 1]} ${tahun} dicatat (${formatRupiah(nominal)} per anggota).`);
}

export async function createCapitalTx(fd: FormData): Promise<ActionResult> {
  await requireProfile(["bendahara"]);
  const member = str(fd.get("member_id")), jenis = str(fd.get("jenis")), tanggal = str(fd.get("tanggal"));
  const catatan = str(fd.get("catatan")) || null;
  let nominal = int(fd.get("nominal"));
  if (!member) return fail("Pilih anggota.");
  if (!(JENIS_MANUAL as readonly string[]).includes(jenis)) return fail("Pilih jenis transaksi.");
  if (!isDate(tanggal)) return fail("Tanggal tidak valid.");

  const supabase = await createClient();
  if (Number.isNaN(nominal) && jenis === "simpanan_pokok") {
    const { data } = await supabase.from("app_settings").select("simpanan_pokok_nominal").maybeSingle();
    nominal = Number(data?.simpanan_pokok_nominal ?? 0);
  }
  if (!(nominal > 0)) return fail("Nominal harus lebih dari 0.");

  const { data: m } = await supabase.from("members").select("status").eq("id", member).maybeSingle();
  if (m?.status !== "aktif") return fail("Anggota tidak aktif.");

  if (jenis === "pengambilan_modal") {
    const year = Number(tanggal.slice(0, 4));
    const { data: c } = await supabase.from("v_member_capital").select("modal_sebelum_shu").eq("tahun", year).eq("member_id", member).maybeSingle();
    if (nominal > Number(c?.modal_sebelum_shu ?? 0)) return fail(`Pengambilan melebihi modal anggota (${formatRupiah(c?.modal_sebelum_shu ?? 0)}).`);
  }
  const { error } = await supabase.from("capital_transactions").insert({ member_id: member, jenis, tanggal, nominal, catatan });
  if (error) return error.code === "23505" ? fail("Simpanan pokok anggota ini sudah pernah dicatat.") : dbFail(error);
  return done("Transaksi dicatat.");
}

export async function deleteCapitalTx(fd: FormData): Promise<ActionResult> {
  await requireProfile(["bendahara"]);
  const id = str(fd.get("id"));
  const supabase = await createClient();
  const { data } = await supabase.from("capital_transactions").select("jenis").eq("id", id).maybeSingle();
  if (data?.jenis === "pengembalian_anggota_keluar") return fail("Pengembalian anggota keluar tidak dapat dihapus.");
  const { error } = await supabase.from("capital_transactions").delete().eq("id", id);
  return error ? dbFail(error) : done("Transaksi dihapus.");
}

export async function processMemberExit(fd: FormData): Promise<ActionResult> {
  await requireProfile(["bendahara"]);
  const tanggal = str(fd.get("tanggal"));
  if (!isDate(tanggal)) return fail("Tanggal keluar tidak valid.");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("rpc_process_member_exit", {
    p_member: str(fd.get("member_id")), p_tanggal: tanggal, p_catatan: str(fd.get("catatan")) || null,
  });
  if (error) return fail(error.message);
  revalidatePath("/anggota");
  return done(`Anggota keluar dicatat. Modal dikembalikan: ${formatRupiah(Number(data))}.`);
}
