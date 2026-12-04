"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/auth/session";
import { dbFail, fail, isDate, ok, str, type ActionResult } from "@/lib/action-result";
import { formatRupiah } from "@/lib/format";

export async function createMember(fd: FormData): Promise<ActionResult> {
  await requireProfile(["bendahara"]);
  const nip = str(fd.get("nip")), nama = str(fd.get("nama")), tgl = str(fd.get("tanggal_bergabung"));
  if (!nip || !nama) return fail("NIP dan nama wajib diisi.");
  if (!isDate(tgl)) return fail("Tanggal bergabung tidak valid.");
  const supabase = await createClient();
  const { data: created, error } = await supabase.from("members").insert({ nip, nama, tanggal_bergabung: tgl }).select("id").single();
  if (error) return error.code === "23505" ? fail(`NIP ${nip} sudah terdaftar.`) : dbFail(error);
  const { data: dues } = await supabase.from("v_member_dues").select("nominal").eq("member_id", created.id);
  const total = ((dues ?? []) as { nominal: number }[]).reduce((a, d) => a + Number(d.nominal), 0);
  revalidatePath("/anggota");
  return ok(total > 0 ? `${nama} ditambahkan. Tagihan setoran awal ${formatRupiah(total)} tercatat (lihat detail anggota).` : `${nama} ditambahkan.`);
}

/** Tempel dari Excel: kolom NIP, Nama, Tanggal bergabung (yyyy-mm-dd) dipisah tab, titik koma, atau |. */
export async function importMembers(fd: FormData): Promise<ActionResult> {
  await requireProfile(["bendahara"]);
  const def = str(fd.get("tanggal_default"));
  const lines = str(fd.get("data")).split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length === 0) return fail("Tempel data anggota terlebih dahulu.");

  const rows: { nip: string; nama: string; tanggal_bergabung: string }[] = [];
  const errors: string[] = [];
  const seen = new Set<string>();
  lines.forEach((l, i) => {
    const [nip = "", nama = "", tgl = ""] = l.split(/\t|;|\|/).map((s) => s.trim());
    if (i === 0 && nip.toLowerCase() === "nip") return; // baris judul
    const t = tgl || def;
    if (!nip || !nama) errors.push(`Baris ${i + 1}: NIP/nama kosong`);
    else if (!isDate(t)) errors.push(`Baris ${i + 1}: tanggal bergabung tidak valid`);
    else if (seen.has(nip)) errors.push(`Baris ${i + 1}: NIP ${nip} ganda`);
    else { seen.add(nip); rows.push({ nip, nama, tanggal_bergabung: t }); }
  });
  if (errors.length) return fail(errors.slice(0, 5).join("; ") + (errors.length > 5 ? ` (+${errors.length - 5} lainnya)` : ""));

  const supabase = await createClient();
  const { error } = await supabase.from("members").insert(rows);
  if (error) return error.code === "23505" ? fail("Ada NIP yang sudah terdaftar. Tidak ada data yang tersimpan.") : dbFail(error);
  revalidatePath("/anggota");
  return ok(`${rows.length} anggota berhasil diimpor.`);
}

export async function updateMember(fd: FormData): Promise<ActionResult> {
  await requireProfile(["bendahara"]);
  const id = str(fd.get("id")), nip = str(fd.get("nip")), nama = str(fd.get("nama"));
  const tgl = str(fd.get("tanggal_bergabung")), catatan = str(fd.get("catatan"));
  if (!id || !nip || !nama) return fail("NIP dan nama wajib diisi.");
  if (!isDate(tgl)) return fail("Tanggal bergabung tidak valid.");
  const supabase = await createClient();
  const { error } = await supabase.from("members").update({ nip, nama, tanggal_bergabung: tgl, catatan: catatan || null }).eq("id", id);
  if (error) return error.code === "23505" ? fail(`NIP ${nip} sudah dipakai anggota lain.`) : dbFail(error);
  revalidatePath("/anggota");
  revalidatePath(`/anggota/${id}`);
  return ok("Data anggota disimpan.");
}

export async function setMemberPin(fd: FormData): Promise<ActionResult> {
  await requireProfile(["bendahara"]);
  const supabase = await createClient();
  const { error } = await supabase.rpc("rpc_set_member_pin", { p_member: str(fd.get("member_id")), p_pin: str(fd.get("pin")) });
  return error ? fail(error.message) : ok("PIN disimpan. Sampaikan PIN ini langsung kepada anggota.");
}

/** Catat pembayaran seluruh tagihan setoran anggota (pokok + wajib mundur) sebagai simpanan. */
export async function bayarTagihanAnggota(fd: FormData): Promise<ActionResult> {
  await requireProfile(["bendahara"]);
  const member = str(fd.get("member_id")), tanggal = str(fd.get("tanggal"));
  if (!isDate(tanggal)) return fail("Tanggal pembayaran tidak valid.");
  const supabase = await createClient();
  const { data } = await supabase.from("v_member_dues").select("tahun,jenis,periode_bulan,nominal").eq("member_id", member).eq("lunas", false);
  const dues = (data ?? []) as { tahun: number; jenis: string; periode_bulan: number | null; nominal: number }[];
  if (dues.length === 0) return fail("Tidak ada tagihan yang belum dibayar.");
  if (dues.some((d) => d.tahun !== Number(tanggal.slice(0, 4)))) return fail("Tanggal pembayaran harus berada di tahun yang sama dengan tagihan.");
  const { error } = await supabase.from("capital_transactions").insert(
    dues.map((d) => ({ member_id: member, jenis: d.jenis, tanggal, periode_bulan: d.periode_bulan, nominal: Number(d.nominal) })),
  );
  if (error) return dbFail(error);
  revalidatePath(`/anggota/${member}`);
  revalidatePath("/simpanan");
  return ok(`${dues.length} tagihan lunas, total ${formatRupiah(dues.reduce((a, d) => a + Number(d.nominal), 0))}.`);
}

/** Membebaskan satu tagihan (mis. kebijakan khusus). Tercatat di audit log. */
export async function bebaskanTagihan(fd: FormData): Promise<ActionResult> {
  await requireProfile(["bendahara"]);
  const supabase = await createClient();
  const { error } = await supabase.from("member_dues").delete().eq("id", str(fd.get("id")));
  if (error) return dbFail(error);
  revalidatePath(`/anggota/${str(fd.get("member_id"))}`);
  return ok("Tagihan dibebaskan.");
}
