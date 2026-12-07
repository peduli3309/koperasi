"use server";

import { requireProfile } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

/* eslint-disable @typescript-eslint/no-explicit-any */
export type RincianKey =
  | "bagi_hasil_pinjaman"
  | "bagi_hasil_pelunasan"
  | "bagi_hasil_bank"
  | "pendapatan_lain"
  | "pengeluaran"
  | "jasa_bon"
  | "piutang_bon"
  | "piutang_pinjaman"
  | "dana_sosial"
  | "hutang_shu"
  | "modal_anggota";

export interface RincianItem {
  id: string;
  tanggal?: string | null;
  bulan?: number | null;
  pihak?: string | null;
  keterangan: string | null;
  nominal: number;
  isSummary?: boolean;
}

export interface RincianResponse {
  key: RincianKey;
  judul: string;
  tahun: number;
  total: number;
  items: RincianItem[];
}

const JUDUL_RINCIAN: Record<RincianKey, string> = {
  bagi_hasil_pinjaman: "Bagi hasil pinjaman",
  bagi_hasil_pelunasan: "Bagi hasil pelunasan pinjaman",
  bagi_hasil_bank: "Bagi hasil rekening bank",
  pendapatan_lain: "Pendapatan lain",
  pengeluaran: "Jumlah pengeluaran",
  jasa_bon: "Jasa bon dibagi rata (di luar SHU)",
  piutang_bon: "Piutang bon",
  piutang_pinjaman: "Piutang pinjaman (sisa pokok)",
  dana_sosial: "Dana sosial",
  hutang_shu: "Hutang SHU & honor belum dibayar",
  modal_anggota: "Modal anggota (setelah SHU disertakan)",
};

const TIPE_PAYOUT: Record<string, string> = {
  shu_anggota: "SHU anggota",
  dana_pengurus: "Honor / dana pengurus",
};

function extractMonth(
  periodeBulan: unknown,
  tanggal: string | null | undefined
): number | null {
  if (periodeBulan !== null && periodeBulan !== undefined && periodeBulan !== "") {
    const num = Number(periodeBulan);
    if (Number.isInteger(num) && num >= 1 && num <= 12) {
      return num;
    }
  }
  if (!tanggal) return null;
  const parsed = new Date(`${tanggal}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.getMonth() + 1;
}

async function getPreviewCalc(
  supabase: Awaited<ReturnType<typeof createClient>>,
  tahun: number
): Promise<any> {
  const { data, error } = await supabase.rpc("rpc_preview_tutup_buku", {
    p_tahun: tahun,
  });
  if (error) throw new Error(error.message);
  return data;
}

export async function getRincianTransaksi(
  tahun: number,
  key: RincianKey
): Promise<RincianResponse> {
  await requireProfile(["bendahara", "super_admin"]);
  const supabase = await createClient();

  if (key === "bagi_hasil_pinjaman" || key === "bagi_hasil_pelunasan") {
    const col = key === "bagi_hasil_pinjaman" ? "jasa_dibayar" : "pinalti_jasa";
    const { data, error } = await supabase
      .from("loan_payments")
      .select(
        `id, tanggal, periode_bulan, catatan, ${col}, loans(members(nama))`
      )
      .eq("tahun", tahun)
      .gt(col, 0)
      .order("tanggal", { ascending: false })
      .order("created_at", { ascending: false });

    if (error) throw new Error(error.message);

    const items: RincianItem[] = ((data ?? []) as any[]).map((row) => ({
      id: row.id,
      tanggal: row.tanggal,
      bulan: key === "bagi_hasil_pinjaman" ? extractMonth(row.periode_bulan, row.tanggal) : null,
      pihak: row.loans?.members?.nama ?? null,
      keterangan: row.catatan ?? null,
      nominal: Number(row[col] ?? 0),
    }));

    return {
      key,
      judul: JUDUL_RINCIAN[key],
      tahun,
      total: items.reduce((acc, item) => acc + item.nominal, 0),
      items,
    };
  }

  if (key === "bagi_hasil_bank" || key === "pendapatan_lain") {
    const kategori = key === "bagi_hasil_bank" ? "bagi_hasil_bank" : "lainnya";
    const { data, error } = await supabase
      .from("other_incomes")
      .select("id, tanggal, nominal, keterangan")
      .eq("tahun", tahun)
      .eq("kategori", kategori)
      .order("tanggal", { ascending: false })
      .order("created_at", { ascending: false });

    if (error) throw new Error(error.message);

    const items: RincianItem[] = ((data ?? []) as any[]).map((row) => ({
      id: row.id,
      tanggal: row.tanggal,
      keterangan: row.keterangan ?? null,
      nominal: Number(row.nominal ?? 0),
    }));

    return {
      key,
      judul: JUDUL_RINCIAN[key],
      tahun,
      total: items.reduce((acc, item) => acc + item.nominal, 0),
      items,
    };
  }

  if (key === "pengeluaran") {
    const { data, error } = await supabase
      .from("expenses")
      .select("id, tanggal, nominal, keterangan")
      .eq("tahun", tahun)
      .order("tanggal", { ascending: false })
      .order("created_at", { ascending: false });

    if (error) throw new Error(error.message);

    const items: RincianItem[] = ((data ?? []) as any[]).map((row) => ({
      id: row.id,
      tanggal: row.tanggal,
      keterangan: row.keterangan ?? null,
      nominal: Number(row.nominal ?? 0),
    }));

    return {
      key,
      judul: JUDUL_RINCIAN[key],
      tahun,
      total: items.reduce((acc, item) => acc + item.nominal, 0),
      items,
    };
  }

  if (key === "jasa_bon") {
    const { data, error } = await supabase
      .from("bon_payments")
      .select("id, tanggal, catatan, jasa_dibayar, bons(members(nama))")
      .eq("tahun", tahun)
      .gt("jasa_dibayar", 0)
      .order("tanggal", { ascending: false })
      .order("created_at", { ascending: false });

    if (error) throw new Error(error.message);

    const items: RincianItem[] = ((data ?? []) as any[]).map((row) => ({
      id: row.id,
      tanggal: row.tanggal,
      pihak: row.bons?.members?.nama ?? null,
      keterangan: row.catatan ?? null,
      nominal: Number(row.jasa_dibayar ?? 0),
    }));

    return {
      key,
      judul: JUDUL_RINCIAN[key],
      tahun,
      total: items.reduce((acc, item) => acc + item.nominal, 0),
      items,
    };
  }

  if (key === "piutang_bon") {
    const { data, error } = await supabase
      .from("v_bons")
      .select("*")
      .gt("piutang", 0);

    if (error) throw new Error(error.message);

    const items: RincianItem[] = ((data ?? []) as any[]).map((row, idx) => ({
      id: String(row.id ?? idx),
      tanggal: row.tanggal ?? null,
      pihak: row.nama ?? row.member_nama ?? null,
      keterangan: row.keterangan ?? row.catatan ?? row.status ?? null,
      nominal: Number(row.piutang ?? 0),
    }));

    return {
      key,
      judul: JUDUL_RINCIAN[key],
      tahun,
      total: items.reduce((acc, item) => acc + item.nominal, 0),
      items,
    };
  }

  if (key === "piutang_pinjaman") {
    const { data, error } = await supabase
      .from("v_loans")
      .select("*")
      .eq("status", "berjalan")
      .gt("sisa_pokok", 0);

    if (error) throw new Error(error.message);

    const items: RincianItem[] = ((data ?? []) as any[]).map((row, idx) => ({
      id: String(row.id ?? idx),
      tanggal: row.tanggal ?? null,
      pihak: row.nama ?? row.member_nama ?? null,
      keterangan: row.keterangan ?? row.catatan ?? "Pinjaman berjalan",
      nominal: Number(row.sisa_pokok ?? 0),
    }));

    return {
      key,
      judul: JUDUL_RINCIAN[key],
      tahun,
      total: items.reduce((acc, item) => acc + item.nominal, 0),
      items,
    };
  }

  if (key === "dana_sosial") {
    const [entriesRes, calc] = await Promise.all([
      supabase
        .from("social_fund_entries")
        .select("*")
        .eq("tahun", tahun)
        .order("tanggal", { ascending: false }),
      getPreviewCalc(supabase, tahun),
    ]);

    if (entriesRes.error) throw new Error(entriesRes.error.message);

    const alokasiSosial = Number(calc?.alokasi?.sosial ?? 0);
    const sisaHonor = Number(calc?.pengurus?.sisa_honor ?? 0);

    const mutasiItems: RincianItem[] = ((entriesRes.data ?? []) as any[]).map(
      (row, idx) => {
        const masuk = Number(row.masuk ?? 0);
        const keluar = Number(row.keluar ?? 0);
        const net = masuk - keluar;
        return {
          id: String(row.id ?? idx),
          tanggal: row.tanggal ?? null,
          keterangan:
            row.keterangan ??
            row.catatan ??
            (keluar > 0 && masuk === 0
              ? "Pengeluaran dana sosial"
              : "Mutasi dana sosial"),
          nominal: net,
        };
      }
    );

    const items: RincianItem[] = [
      ...mutasiItems,
      {
        id: "alokasi-sosial-shu",
        tanggal: null,
        keterangan: "Alokasi dana sosial dari SHU tahun berjalan",
        nominal: alokasiSosial,
        isSummary: true,
      },
      {
        id: "sisa-honor-sosial",
        tanggal: null,
        keterangan: "Sisa pembulatan honor pengurus masuk dana sosial",
        nominal: sisaHonor,
        isSummary: true,
      },
    ];

    return {
      key,
      judul: JUDUL_RINCIAN[key],
      tahun,
      total: items.reduce((acc, item) => acc + item.nominal, 0),
      items,
    };
  }

  if (key === "hutang_shu") {
    const [unpaidRes, calc] = await Promise.all([
      supabase
        .from("shu_payouts")
        .select("id, tahun, tipe, nominal, members(nama)")
        .is("tanggal_dibayar", null)
        .order("tahun")
        .order("tipe"),
      getPreviewCalc(supabase, tahun),
    ]);

    if (unpaidRes.error) throw new Error(unpaidRes.error.message);

    const hutangShuBaru = Number(calc?.total_diterima ?? 0);
    const honorBaru = Number(calc?.pengurus?.dibayar ?? 0);

    const items: RincianItem[] = [
      ...((unpaidRes.data ?? []) as any[]).map((row) => ({
        id: row.id,
        tanggal: null,
        pihak: row.members?.nama ?? null,
        keterangan: `${TIPE_PAYOUT[row.tipe] ?? row.tipe} (${row.tahun}) belum dibayar`,
        nominal: Number(row.nominal ?? 0),
      })),
      {
        id: "hutang-shu-baru",
        tanggal: null,
        keterangan: `SHU anggota tahun ${tahun} (dibulatkan ke bawah)`,
        nominal: hutangShuBaru,
        isSummary: true,
      },
      {
        id: "hutang-honor-baru",
        tanggal: null,
        keterangan: `Honor pengurus tahun ${tahun} (dibulatkan ke bawah)`,
        nominal: honorBaru,
        isSummary: true,
      },
    ];

    return {
      key,
      judul: JUDUL_RINCIAN[key],
      tahun,
      total: items.reduce((acc, item) => acc + item.nominal, 0),
      items,
    };
  }

  // key === "modal_anggota" -> ringkasan per anggota (modal awal, setoran wajib, modal keluar, SHU)
  const [capRes, calc] = await Promise.all([
    supabase.from("v_member_capital").select("*").eq("tahun", tahun),
    getPreviewCalc(supabase, tahun),
  ]);

  if (capRes.error) throw new Error(capRes.error.message);

  const anggotaCalcList = (calc?.anggota ?? []) as any[];
  const calcByMember = new Map<string, any>(
    anggotaCalcList.map((a) => [String(a.member_id), a])
  );

  const capList = (capRes.data ?? []) as any[];
  const memberIds = Array.from(
    new Set([
      ...capList.map((c) => String(c.member_id)),
      ...anggotaCalcList.map((a) => String(a.member_id)),
    ])
  );

  const { data: membersData } = memberIds.length
    ? await supabase.from("members").select("id, nama").in("id", memberIds)
    : { data: [] as any[] };
  const namaById = new Map<string, string>(
    ((membersData ?? []) as any[]).map((m) => [String(m.id), m.nama])
  );

  const capByMember = new Map<string, any>(
    capList.map((c) => [String(c.member_id), c])
  );

  const items: RincianItem[] = memberIds
    .map((id) => {
      const c = capByMember.get(id) ?? {};
      const a = calcByMember.get(id) ?? {};

      const modalAwal = Number(a.modal_awal ?? c.modal_awal ?? 0);
      const setoranWajib = Number(a.simpanan_wajib ?? c.simpanan_wajib ?? 0);
      const modalKeluar =
        Number(a.pengambilan_modal ?? c.pengambilan_modal ?? 0) +
        Number(a.modal_dikembalikan ?? c.modal_dikembalikan ?? 0);
      const cadangan = Number(a.cadangan ?? 0);
      const pecahan = Number(a.pecahan ?? 0);
      const shuMasuk = cadangan + pecahan;

      const modalSebelumShu = Number(
        a.modal_sebelum_shu ?? c.modal_sebelum_shu ?? 0
      );
      const modalAkhir =
        a.modal_akhir !== undefined && a.modal_akhir !== null
          ? Number(a.modal_akhir)
          : modalSebelumShu + shuMasuk;

      const parts = [
        `Awal: ${modalAwal.toLocaleString("id-ID")}`,
        `Wajib: ${setoranWajib.toLocaleString("id-ID")}`,
        modalKeluar > 0 ? `Keluar: -${modalKeluar.toLocaleString("id-ID")}` : null,
        shuMasuk > 0 ? `SHU: +${shuMasuk.toLocaleString("id-ID")}` : null,
      ].filter(Boolean);

      return {
        id,
        tanggal: null,
        pihak: a.nama ?? namaById.get(id) ?? "Anggota",
        keterangan: parts.join(" · "),
        nominal: modalAkhir,
      };
    })
    .filter((item) => item.nominal !== 0 || Boolean(item.keterangan))
    .sort((x, y) => (x.pihak ?? "").localeCompare(y.pihak ?? "", "id"));

  return {
    key,
    judul: JUDUL_RINCIAN[key],
    tahun,
    total: items.reduce((acc, item) => acc + item.nominal, 0),
    items,
  };
}