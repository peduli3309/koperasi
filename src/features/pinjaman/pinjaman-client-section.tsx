"use client";

import { useState } from "react";
import Link from "next/link";
import { LoanForm } from "../../app/(dashboard)/pinjaman/loan-form";
import { StrukPinjamanModal } from "@/components/struk/struk-pinjaman-modal";
import { formatRupiah, formatTanggal } from "@/lib/format";

export type LoanRow = {
  id: string;
  nama: string;
  nip: string;
  sumber: string;
  tanggal_mulai: string;
  tenor_bulan: number;
  angsuran_pokok: number;
  jasa_bulanan: number;
  sisa_bulan: number;
  sisa_pokok: number;
  bulan_terbayar: number;
  status: string;
};

type Props = {
  writer: boolean;
  hasActiveScheme: boolean;
  members: { id: string; nama: string; nip: string }[];
  tenorMaks: number;
  today: string;
  filter: string;
  bulan: number;
  filters: Record<string, string>;
  shown: LoanRow[];
};

export function PinjamanClientSection({
  writer,
  hasActiveScheme,
  members,
  tenorMaks,
  today,
  filter,
  bulan,
  filters,
  shown,
}: Props) {
  const [selectedLoanId, setSelectedLoanId] = useState<string | null>(null);
  const [lastCreatedId, setLastCreatedId] = useState<string | null>(null);

  return (
    <>
      {writer && (
        <section className="mb-10">
          <h2 className="font-display flex items-baseline gap-3 border-b border-line pb-2 text-lg font-semibold">
            <span className="text-amber">1</span>Pinjaman baru
          </h2>
          <p className="mt-2 text-sm text-muted">
            Jasa dihitung dari skema aktif dan dibekukan; perubahan skema di kemudian hari tidak
            memengaruhi pinjaman ini.
          </p>
          <div className="mt-3">
            {!hasActiveScheme ? (
              <p className="text-sm text-danger">
                Skema jasa pinjaman belum diaktifkan. Minta Super Admin mengaktifkannya di
                Pengaturan.
              </p>
            ) : (
              <>
                <LoanForm
                  members={members}
                  tenorMaks={tenorMaks}
                  today={today}
                  onCreated={(id) => setLastCreatedId(id)}
                />

                {lastCreatedId && (
                  <div className="mt-4 flex items-center justify-between gap-3 border border-line bg-surface p-3 text-sm">
                    <span>Pinjaman baru berhasil dicatat.</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedLoanId(lastCreatedId)}
                        className="btn-primary text-xs"
                      >
                        Lihat &amp; cetak struk
                      </button>
                      <button
                        type="button"
                        onClick={() => setLastCreatedId(null)}
                        className="btn-quiet text-xs"
                      >
                        Tutup
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </section>
      )}

      <section className="mb-10">
        <h2 className="font-display flex items-baseline gap-3 border-b border-line pb-2 text-lg font-semibold">
          <span className="text-amber">3</span>Daftar pinjaman
        </h2>
        <div className="mt-3">
          <nav className="mb-3 flex gap-1 text-sm" aria-label="Filter pinjaman">
            {Object.entries(filters).map(([k, v]) => (
              <Link
                key={k}
                href={`/pinjaman?f=${k}&bulan=${bulan}`}
                aria-current={k === filter ? "page" : undefined}
                className={`border-b-2 px-3 py-1.5 ${
                  k === filter
                    ? "border-amber font-medium"
                    : "border-transparent text-muted hover:text-ink"
                }`}
              >
                {v}
              </Link>
            ))}
          </nav>

          {shown.length === 0 ? (
            <p className="text-sm text-muted">Tidak ada pinjaman pada filter ini.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b-2 border-ink">
                  <tr>
                    <th className="py-2 pr-4 font-medium">Anggota</th>
                    <th className="py-2 pr-4 font-medium">Mulai</th>
                    <th className="py-2 pr-4 text-right font-medium">Terbayar</th>
                    <th className="py-2 pr-4 text-right font-medium">Angsuran/bln</th>
                    <th className="py-2 pr-4 text-right font-medium">Sisa pokok</th>
                    <th className="py-2 pr-4 font-medium">Status</th>
                    <th className="py-2 font-medium">Struk</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((l) => (
                    <tr key={l.id} className="border-b border-line">
                      <td className="py-2 pr-4">
                        <Link
                          href={`/pinjaman/${l.id}`}
                          className="font-medium underline-offset-4 hover:underline"
                        >
                          {l.nama}
                        </Link>
                      </td>
                      <td className="py-2 pr-4">
                        {l.sumber === "migrasi" ? "saldo awal" : formatTanggal(l.tanggal_mulai)}
                      </td>
                      <td className="py-2 pr-4 text-right tabular-nums">
                        {l.bulan_terbayar}/{l.tenor_bulan}
                      </td>
                      <td className="py-2 pr-4 text-right tabular-nums">
                        {formatRupiah(Number(l.angsuran_pokok) + Number(l.jasa_bulanan))}
                      </td>
                      <td className="py-2 pr-4 text-right tabular-nums">
                        {formatRupiah(l.sisa_pokok)}
                      </td>
                      <td className="py-2 pr-4">
                        {l.status === "lunas" ? (
                          <span className="text-ok">Lunas</span>
                        ) : (
                          `${l.sisa_bulan} bln lagi`
                        )}
                      </td>
                      <td className="py-2">
                        <button
                          type="button"
                          onClick={() => setSelectedLoanId(l.id)}
                          className="underline-offset-4 hover:underline"
                        >
                          Cetak struk
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      <StrukPinjamanModal loanId={selectedLoanId} onClose={() => setSelectedLoanId(null)} />
    </>
  );
}