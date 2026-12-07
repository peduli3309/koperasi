"use client";

import { Fragment, useEffect, useState, useTransition } from "react";
import { formatRupiah, formatTanggal } from "@/lib/format";
import {
  getRincianTransaksi,
  type RincianKey,
  type RincianResponse,
} from "@/features/tutup-buku/rincian-actions";

interface RincianRowProps {
  tahun: number;
  rincianKey: RincianKey;
  label: string;
  value: unknown;
  indent?: boolean;
  strong?: boolean;
}

const NAMA_BULAN: Record<number, string> = {
  1: "Januari",
  2: "Februari",
  3: "Maret",
  4: "April",
  5: "Mei",
  6: "Juni",
  7: "Juli",
  8: "Agustus",
  9: "September",
  10: "Oktober",
  11: "November",
  12: "Desember",
};

export function RincianRow({
  tahun,
  rincianKey,
  label,
  value,
  indent,
  strong,
}: RincianRowProps) {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<RincianResponse | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        setData(null);
        setErr(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  const handleOpen = () => {
    setOpen(true);
    setData(null);
    setErr(null);
    startTransition(async () => {
      try {
        const res = await getRincianTransaksi(tahun, rincianKey);
        setData(res);
      } catch (e: unknown) {
        setErr(
          e instanceof Error ? e.message : "Gagal memuat rincian transaksi."
        );
      }
    });
  };

  const handleClose = () => {
    setOpen(false);
    setData(null);
    setErr(null);
  };

  const hasTanggal = Boolean(data?.items.some((item) => item.tanggal));
  const hasPihak = Boolean(data?.items.some((item) => item.pihak));

  return (
    <>
      <tr
        onClick={handleOpen}
        title="Klik untuk melihat rincian"
        className={`cursor-pointer transition-colors hover:bg-black/[0.03] ${
          strong
            ? "border-t-[3px] border-double border-ink font-medium"
            : "border-b border-line"
        }`}
      >
        <td className={`py-1.5 pr-4 ${indent ? "pl-4 text-muted" : ""}`}>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleOpen();
            }}
            className="text-left underline decoration-dotted underline-offset-4 hover:text-ink"
          >
            {label}
          </button>
        </td>
        <td className="py-1.5 text-right tabular-nums">
          {formatRupiah(Number(value ?? 0))}
        </td>
      </tr>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          onClick={handleClose}
        >
          <div
            className="flex max-h-[85vh] w-full max-w-4xl flex-col overflow-hidden border border-line bg-white shadow-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-line px-5 py-4">
              <div>
                <h3 className="font-display text-base font-semibold">
                  {data?.judul ?? label} — Tahun {tahun}
                </h3>
                <p className="mt-0.5 text-xs text-muted">
                  Rincian pos perhitungan tutup buku
                </p>
              </div>
              <button
                type="button"
                onClick={handleClose}
                className="border border-line px-2.5 py-1 text-xs hover:bg-black/5"
              >
                Tutup
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4">
              {isPending && !data ? (
                <p className="py-8 text-center text-sm text-muted">
                  Memuat rincian...
                </p>
              ) : err ? (
                <p
                  role="alert"
                  className="border-l-4 border-danger px-3 py-2 text-sm text-danger"
                >
                  {err}
                </p>
              ) : !data || data.items.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted">
                  Tidak ada data rincian pada pos ini.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b-2 border-ink">
                      <tr>
                        {hasTanggal && (
                          <th className="py-2 pr-3 font-medium">Tanggal</th>
                        )}
                        {hasPihak && (
                          <th className="py-2 pr-3 font-medium">
                            {rincianKey === "modal_anggota" ||
                            rincianKey === "piutang_bon" ||
                            rincianKey === "piutang_pinjaman"
                              ? "Anggota"
                              : "Pihak"}
                          </th>
                        )}
                        <th className="py-2 pr-3 font-medium">Keterangan</th>
                        <th className="py-2 text-right font-medium">Nominal</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.key === "bagi_hasil_pinjaman" ? (
                        (() => {
                          const grouped = new Map<
                            number,
                            {
                              bulanNum: number;
                              labelBulan: string;
                              rows: typeof data.items;
                              subtotal: number;
                            }
                          >();

                          for (const item of data.items) {
                            const b = item.bulan ?? 0;
                            const labelBulan =
                              b >= 1 && b <= 12
                                ? `${NAMA_BULAN[b]} ${data.tahun}`
                                : "Lainnya / Tanpa Bulan";

                            if (!grouped.has(b)) {
                              grouped.set(b, {
                                bulanNum: b,
                                labelBulan,
                                rows: [],
                                subtotal: 0,
                              });
                            }
                            const g = grouped.get(b)!;
                            g.rows.push(item);
                            g.subtotal += item.nominal;
                          }

                          const groups = Array.from(grouped.values()).sort(
                            (a, b) => a.bulanNum - b.bulanNum
                          );
                          const colCount =
                            (hasTanggal ? 1 : 0) + (hasPihak ? 1 : 0) + 2;

                          return groups.map((g) => (
                            <Fragment key={g.bulanNum}>
                              <tr className="border-b border-line bg-black/[0.04] font-semibold">
                                <td
                                  colSpan={colCount - 1}
                                  className="py-2 pr-3"
                                >
                                  {g.labelBulan} ({g.rows.length} transaksi)
                                </td>
                                <td className="py-2 text-right tabular-nums">
                                  {formatRupiah(g.subtotal)}
                                </td>
                              </tr>
                              {g.rows.map((item) => (
                                <tr
                                  key={item.id}
                                  className="border-b border-line"
                                >
                                  {hasTanggal && (
                                    <td className="py-2 pr-3 whitespace-nowrap">
                                      {item.tanggal
                                        ? formatTanggal(item.tanggal)
                                        : "-"}
                                    </td>
                                  )}
                                  {hasPihak && (
                                    <td className="py-2 pr-3">
                                      {item.pihak ?? "-"}
                                    </td>
                                  )}
                                  <td className="py-2 pr-3 text-muted">
                                    {item.keterangan || "-"}
                                  </td>
                                  <td className="py-2 text-right font-medium tabular-nums">
                                    {formatRupiah(item.nominal)}
                                  </td>
                                </tr>
                              ))}
                            </Fragment>
                          ));
                        })()
                      ) : (
                        data.items.map((item) => (
                          <tr
                            key={item.id}
                            className={`border-b border-line ${
                              item.isSummary ? "bg-black/[0.02] italic" : ""
                            }`}
                          >
                            {hasTanggal && (
                              <td className="py-2 pr-3 whitespace-nowrap">
                                {item.tanggal
                                  ? formatTanggal(item.tanggal)
                                  : "-"}
                              </td>
                            )}
                            {hasPihak && (
                              <td className="py-2 pr-3">{item.pihak ?? "-"}</td>
                            )}
                            <td className="py-2 pr-3 text-muted">
                              {item.keterangan || "-"}
                            </td>
                            <td className="py-2 text-right font-medium tabular-nums">
                              {formatRupiah(item.nominal)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                    <tfoot>
                      <tr className="border-t-[3px] border-double border-ink font-semibold">
                        <td
                          colSpan={(hasTanggal ? 1 : 0) + (hasPihak ? 1 : 0) + 1}
                          className="pt-2.5 pr-3"
                        >
                          Total ({data.items.length} baris)
                        </td>
                        <td className="pt-2.5 text-right tabular-nums">
                          {formatRupiah(data.total)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}