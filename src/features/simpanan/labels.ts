export const JENIS_LABEL: Record<string, string> = {
  simpanan_pokok: "Simpanan pokok",
  simpanan_wajib: "Simpanan wajib",
  simpanan_sukarela: "Simpanan sukarela",
  tambahan_modal: "Tambahan modal",
  pengambilan_modal: "Pengambilan modal",
  pengembalian_anggota_keluar: "Pengembalian (anggota keluar)",
};
/** Jenis yang boleh diinput manual lewat form "transaksi lain". */
export const JENIS_MANUAL = ["simpanan_pokok", "simpanan_sukarela", "tambahan_modal", "pengambilan_modal"] as const;
