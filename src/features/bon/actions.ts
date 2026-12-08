"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/auth/session";
import { dbFail, fail, int, isDate, ok, str, type ActionResult } from "@/lib/action-result";
import { formatRupiah } from "@/lib/format";

const done = (m: string, id?: string) => {
  revalidatePath("/bon");
  return ok(m, id);
};

const addDays = (iso: string, days: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

export async function createBon(fd: FormData): Promise<ActionResult> {
  await requireProfile(["bendahara"]);
  const member = str(fd.get("member_id"));
  const nominal = int(fd.get("nominal"));
  const pinjam = str(fd.get("tanggal_pinjam"));
  let tempo = str(fd.get("tanggal_jatuh_tempo"));

  if (!member) return fail("Pilih anggota.");
  if (!(nominal > 0)) return fail("Nominal harus lebih dari 0.");
  if (!isDate(pinjam)) return fail("Tanggal pinjam tidak valid.");

  const supabase = await createClient();
  const { data: st } = await supabase
    .from("app_settings")
    .select("biaya_jasa_bon,bon_jatuh_tempo_hari")
    .maybeSingle();

  if (!tempo) tempo = addDays(pinjam, Number(st?.bon_jatuh_tempo_hari ?? 30));
  if (!isDate(tempo) || tempo < pinjam) return fail("Tanggal jatuh tempo tidak valid.");

  const { data: m } = await supabase.from("members").select("status").eq("id", member).maybeSingle();
  if (m?.status !== "aktif") return fail("Anggota tidak aktif.");

  const { data: inserted, error } = await supabase
    .from("bons")
    .insert({
      member_id: member,
      nominal,
      tanggal_pinjam: pinjam,
      tanggal_jatuh_tempo: tempo,
      biaya_jasa: Number(st?.biaya_jasa_bon ?? 0),
      tahun: Number(pinjam.slice(0, 4)),
    })
    .select("id")
    .single();

  if (error) return dbFail(error);
  return done("Bon dicatat.", inserted.id);
}

/** Pembayaran bon, penuh atau sebagian (cicil). Jasa bawaan = jasa bon bila lewat jatuh tempo & belum pernah dikenakan. */
export async function bayarBon(fd: FormData): Promise<ActionResult> {
  await requireProfile(["bendahara"]);
  const id = str(fd.get("bon_id"));
  const tanggal = str(fd.get("tanggal"));
  const jasaRaw = str(fd.get("jasa"));
  const pokokRaw = str(fd.get("pokok"));

  if (!isDate(tanggal)) return fail("Tanggal pembayaran tidak valid.");

  const supabase = await createClient();
  const { data: b } = await supabase
    .from("v_bons")
    .select("status,sisa,nominal")
    .eq("id", id)
    .maybeSingle();

  if (!b) return fail("Bon tidak ditemukan.");
  if (b.status === "lunas" || b.status === "dikonversi") {
    return fail("Bon ini sudah lunas atau sudah dikonversi.");
  }

  const pokok = pokokRaw === "" ? Number(b.sisa) : Math.round(Number(pokokRaw));
  const jasa = jasaRaw === "" ? 0 : Math.round(Number(jasaRaw));

  if (!(pokok > 0) || pokok > Number(b.sisa)) {
    return fail(`Pembayaran pokok harus 1 sampai ${formatRupiah(b.sisa)}.`);
  }
  if (!(jasa >= 0)) return fail("Jasa tidak valid.");

  const { error } = await supabase
    .from("bon_payments")
    .insert({ bon_id: id, tanggal, pokok_dibayar: pokok, jasa_dibayar: jasa });

  if (error) return dbFail(error);

  const sisa = Number(b.sisa) - pokok;
  return done(
    sisa === 0
      ? `Bon lunas (${formatRupiah(pokok)}${jasa ? ` + jasa ${formatRupiah(jasa)}` : ""}).`
      : `Dibayar ${formatRupiah(pokok)}. Sisa bon ${formatRupiah(sisa)}.`
  );
}

/** Verifikasi manual Bendahara: bon jatuh tempo -> pinjaman reguler dengan tenor yang diisi manual. */
export async function konversiBon(fd: FormData): Promise<ActionResult> {
  await requireProfile(["bendahara"]);
  const tenor = int(fd.get("tenor"));
  const mulai = str(fd.get("tanggal_mulai"));

  if (!(tenor >= 1)) return fail("Isi tenor (jumlah bulan).");
  if (!isDate(mulai)) return fail("Tanggal mulai tidak valid.");

  const supabase = await createClient();
  const { data: loanId, error } = await supabase.rpc("rpc_convert_bon", {
    p_bon: str(fd.get("bon_id")),
    p_tenor: tenor,
    p_tanggal_mulai: mulai,
  });

  if (error) return fail(error.message);

  const { data: l } = await supabase
    .from("v_loans")
    .select("angsuran_pokok,jasa_bulanan,tenor_bulan")
    .eq("id", loanId)
    .maybeSingle();

  revalidatePath("/pinjaman");
  return done(
    l
      ? `Bon dikonversi menjadi pinjaman ${l.tenor_bulan} bulan: angsuran pokok ${formatRupiah(l.angsuran_pokok)} + jasa ${formatRupiah(l.jasa_bulanan)} per bulan.`
      : "Bon dikonversi menjadi pinjaman."
  );
}

export async function deleteBon(fd: FormData): Promise<ActionResult> {
  await requireProfile(["bendahara"]);
  const supabase = await createClient();
  const { error } = await supabase
    .from("bons")
    .delete()
    .eq("id", str(fd.get("id")))
    .eq("is_migrasi", false);

  return error
    ? error.code === "23503"
      ? fail("Bon sudah memiliki pelunasan/konversi dan tidak dapat dihapus.")
      : dbFail(error)
    : done("Bon dihapus.");
}