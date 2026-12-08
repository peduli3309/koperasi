"use client";

import { useState } from "react";
import { ActionForm } from "@/components/action-form";
import { StrukPotonganModal, type BatchMeta } from "@/components/struk/struk-potongan-modal";
import { batalkanPotongan } from "@/features/potongan/actions";
import { formatRupiah, formatTanggal } from "@/lib/format";
import type { ActionResult } from "@/lib/action-result";

export type BatchRow = {
  id: string;
  tahun: number;
  bulan: number;
  tanggal: string;
  jumlah_anggota: number;
  total_dihitung: number;
  total_diterima: number | null;
  selisih: number | null;
  catatan: string | null;
};

export function PotonganBatchesList({
  batches,
  writer,
}: {
  batches: BatchRow[];
  writer: boolean;
}) {
  const [selectedBatch, setSelectedBatch] = useState<BatchMeta | null>(null);

  if (batches.length === 0) return null;

  return (
    <section className="no-print mt-12">
      <h2 className="font-display mb-3 border-b border-line pb-2 text-lg font-semibold">
        Sudah dicatat bulan ini
      </h2>
      <ul className="text-sm">
        {batches.map((b) => (
          <li
            key={b.id}
            className="flex flex-wrap items-center justify-between gap-3 border-b border-line py-2"
          >
            <div>
              <p>
                {formatTanggal(b.tanggal)} · {b.jumlah_anggota} anggota ·{" "}
                <b className="tabular-nums">{formatRupiah(b.total_dihitung)}</b>
              </p>
              <p className="text-muted">
                {b.total_diterima != null
                  ? `Diterima ${formatRupiah(b.total_diterima)}${
                      Number(b.selisih) !== 0
                        ? `, selisih ${formatRupiah(Number(b.selisih))}`
                        : ", cocok"
                    }`
                  : "Tanpa pencocokan"}
                {b.catatan ? ` · ${b.catatan}` : ""}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setSelectedBatch({
                    id: b.id,
                    tahun: b.tahun,
                    bulan: b.bulan,
                    tanggal: b.tanggal,
                  })
                }
                className="btn-quiet text-xs"
              >
                Cetak struk anggota
              </button>

              {writer && (
                <ActionForm
                  action={batalkanPotongan as (fd: FormData) => Promise<ActionResult>}
                  submitLabel="Batalkan"
                  variant="danger"
                  confirmText="Batalkan potongan gaji ini? Semua setoran dan angsuran di dalamnya akan dihapus."
                >
                  <input type="hidden" name="id" value={b.id} />
                </ActionForm>
              )}
            </div>
          </li>
        ))}
      </ul>

      <StrukPotonganModal
        open={Boolean(selectedBatch)}
        onClose={() => setSelectedBatch(null)}
        batch={selectedBatch}
      />
    </section>
  );
}