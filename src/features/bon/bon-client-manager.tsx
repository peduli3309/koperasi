"use client";

import { useState } from "react";
import Link from "next/link";
import { MoneyInput } from "@/components/money-input";
import { ActionForm } from "@/components/action-form";
import { StrukBonModal } from "@/components/struk/struk-modal";
import { formatRupiah, formatTanggal } from "@/lib/format";
import type { ActionResult } from "@/lib/action-result";

export type BonRow = {
  id: string;
  nama: string;
  nominal: number;
  pokok_terbayar: number;
  sisa: number;
  jasa_dibayar: number;
  tanggal_pinjam: string;
  tanggal_jatuh_tempo: string;
  biaya_jasa: number;
  status: string;
  tanggal_terakhir: string | null;
  is_migrasi: boolean;
};

type MemberOption = { id: string; nip: string; nama: string };

type FilterItem = { label: string; statuses: string[] };

type Props = {
  bons: BonRow[];
  members: MemberOption[];
  today: string;
  writer: boolean;
  filter: string;
  filters: Record<string, FilterItem>;
  statusMap: Record<string, { label: string; cls: string }>;
  jasaBon: number;
  jatuhTempoHari: number;
  tenorMaks: number;
  createBon: (fd: FormData) => Promise<ActionResult>;
  bayarBon: (fd: FormData) => Promise<ActionResult>;
  konversiBon: (fd: FormData) => Promise<ActionResult>;
  deleteBon: (fd: FormData) => Promise<ActionResult>;
};

export function BonClientManager({
  bons,
  members,
  today,
  writer,
  filter,
  filters,
  statusMap,
  jasaBon,
  jatuhTempoHari,
  tenorMaks,
  createBon,
  bayarBon,
  konversiBon,
  deleteBon,
}: Props) {
  const [selectedBonId, setSelectedBonId] = useState<string | null>(null);
  const [lastCreatedId, setLastCreatedId] = useState<string | null>(null);

  return (
    <>
      {writer && (
        <details open={Boolean(lastCreatedId)} className="mb-8 border border-line bg-white p-4">
          <summary className="cursor-pointer font-medium">Catat bon baru</summary>
          <ActionForm
            action={async (fd) => {
              const res = await createBon(fd);
              if (res.ok && res.id) {
                setLastCreatedId(res.id);
              }
              return res;
            }}
            submitLabel="Catat bon"
            resetOnSuccess
            className="mt-4"
          >
            <div className="grid gap-4 sm:grid-cols-4">
              <div className="sm:col-span-2">
                <label className="label">Anggota</label>
                <select
                  name="member_id"
                  required
                  defaultValue=""
                  className="input"
                  aria-label="Anggota"
                >
                  <option value="" disabled>
                    Pilih anggota
                  </option>
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.nama} ({m.nip})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="bn">
                  Nominal (Rp)
                </label>
                <MoneyInput id="bn" name="nominal" required className="input" />
              </div>
              <div>
                <label className="label" htmlFor="bp">
                  Tanggal pinjam
                </label>
                <input
                  id="bp"
                  name="tanggal_pinjam"
                  type="date"
                  defaultValue={today}
                  required
                  className="input"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="label" htmlFor="bt">
                  Jatuh tempo (kosong = {jatuhTempoHari} hari)
                </label>
                <input
                  id="bt"
                  name="tanggal_jatuh_tempo"
                  type="date"
                  className="input"
                />
              </div>
            </div>
            <p className="mt-2 text-sm text-muted">
              Jasa bon {formatRupiah(jasaBon)} (flat) hanya dikenakan jika dibayar setelah jatuh
              tempo.
            </p>
          </ActionForm>

          {lastCreatedId && (
            <div className="mt-4 flex items-center justify-between gap-3 border border-line bg-surface p-3 text-sm">
              <span>Bon baru berhasil dicatat.</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedBonId(lastCreatedId)}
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
        </details>
      )}

      <nav className="mb-4 flex gap-1 text-sm" aria-label="Filter bon">
        {Object.entries(filters).map(([k, v]) => (
          <Link
            key={k}
            href={`/bon?f=${k}`}
            aria-current={k === filter ? "page" : undefined}
            className={`border-b-2 px-3 py-1.5 ${
              k === filter
                ? "border-amber font-medium"
                : "border-transparent text-muted hover:text-ink"
            }`}
          >
            {v.label}
          </Link>
        ))}
      </nav>

      {bons.length === 0 ? (
        <p className="text-sm text-muted">Tidak ada bon pada filter ini.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b-2 border-ink">
              <tr>
                <th className="py-2 pr-4 font-medium">Anggota</th>
                <th className="py-2 pr-4 text-right font-medium">Nominal</th>
                <th className="py-2 pr-4 text-right font-medium">Sisa</th>
                <th className="py-2 pr-4 font-medium">Jatuh tempo</th>
                <th className="py-2 pr-4 font-medium">Status</th>
                <th className="py-2 font-medium">Tindakan</th>
              </tr>
            </thead>
            <tbody>
              {bons.map((b) => {
                const live = b.status === "aktif" || b.status === "jatuh_tempo";
                const jasaDefault =
                  today > b.tanggal_jatuh_tempo && Number(b.jasa_dibayar) === 0
                    ? Number(b.biaya_jasa)
                    : 0;

                return (
                  <tr key={b.id} className="border-b border-line align-top">
                    <td className="py-2.5 pr-4">
                      {b.nama}
                      <span className="block text-muted">
                        dipinjam {formatTanggal(b.tanggal_pinjam)}
                      </span>
                    </td>
                    <td className="py-2.5 pr-4 text-right tabular-nums">
                      {formatRupiah(b.nominal)}
                      {Number(b.pokok_terbayar) > 0 && (
                        <span className="block text-muted">
                          terbayar {formatRupiah(b.pokok_terbayar)}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pr-4 text-right tabular-nums">
                      {formatRupiah(b.sisa)}
                    </td>
                    <td className="py-2.5 pr-4">{formatTanggal(b.tanggal_jatuh_tempo)}</td>
                    <td className={`py-2.5 pr-4 ${statusMap[b.status]?.cls}`}>
                      {statusMap[b.status]?.label}
                      {b.status === "lunas" &&
                        b.tanggal_terakhir &&
                        ` ${formatTanggal(b.tanggal_terakhir)}`}
                    </td>
                    <td className="py-2.5">
                      <div className="space-y-1">
                        <button
                          type="button"
                          onClick={() => setSelectedBonId(b.id)}
                          className="inline-block underline-offset-4 hover:underline"
                        >
                          Cetak struk
                        </button>

                        {writer && live && (
                          <>
                            <details>
                              <summary className="cursor-pointer underline-offset-4 hover:underline">
                                Bayar
                              </summary>
                              <ActionForm
                                action={bayarBon}
                                submitLabel="Catat pembayaran"
                                className="mt-2"
                              >
                                <input type="hidden" name="bon_id" value={b.id} />
                                <div className="grid grid-cols-2 gap-2">
                                  <div>
                                    <label className="label" htmlFor={`bt${b.id}`}>
                                      Tanggal
                                    </label>
                                    <input
                                      id={`bt${b.id}`}
                                      name="tanggal"
                                      type="date"
                                      defaultValue={today}
                                      required
                                      className="input"
                                    />
                                  </div>
                                  <div>
                                    <label className="label" htmlFor={`bk${b.id}`}>
                                      Pokok (Rp)
                                    </label>
                                    <MoneyInput
                                      id={`bk${b.id}`}
                                      name="pokok"
                                      defaultValue={Number(b.sisa)}
                                      className="input"
                                    />
                                  </div>
                                  <div className="col-span-2">
                                    <label className="label" htmlFor={`bj${b.id}`}>
                                      Jasa (Rp)
                                    </label>
                                    <MoneyInput
                                      id={`bj${b.id}`}
                                      name="jasa"
                                      defaultValue={jasaDefault}
                                      className="input"
                                    />
                                  </div>
                                </div>
                                <p className="mt-1 text-muted">
                                  Kurangi pokok untuk membayar sebagian (cicil).
                                </p>
                              </ActionForm>
                            </details>

                            {b.status === "jatuh_tempo" && (
                              <details>
                                <summary className="cursor-pointer underline-offset-4 hover:underline">
                                  Konversi sisa ke pinjaman
                                </summary>
                                <ActionForm
                                  action={konversiBon}
                                  submitLabel="Konversi"
                                  className="mt-2"
                                  confirmText={`Konversi sisa bon ${b.nama} ${formatRupiah(
                                    b.sisa
                                  )} menjadi pinjaman reguler?`}
                                >
                                  <input type="hidden" name="bon_id" value={b.id} />
                                  <div className="grid grid-cols-2 gap-2">
                                    <div>
                                      <label className="label" htmlFor={`t${b.id}`}>
                                        Tenor (bulan)
                                      </label>
                                      <input
                                        id={`t${b.id}`}
                                        name="tenor"
                                        type="number"
                                        min={1}
                                        max={tenorMaks}
                                        required
                                        className="input"
                                      />
                                    </div>
                                    <div>
                                      <label className="label" htmlFor={`m${b.id}`}>
                                        Mulai
                                      </label>
                                      <input
                                        id={`m${b.id}`}
                                        name="tanggal_mulai"
                                        type="date"
                                        defaultValue={today}
                                        required
                                        className="input"
                                      />
                                    </div>
                                  </div>
                                  <p className="mt-1 text-muted">
                                    Jasa mengikuti skema aktif saat ini.
                                  </p>
                                </ActionForm>
                              </details>
                            )}
                          </>
                        )}

                        {writer &&
                          !b.is_migrasi &&
                          live &&
                          Number(b.pokok_terbayar) === 0 && (
                            <ActionForm
                              action={deleteBon}
                              submitLabel="Hapus"
                              variant="danger"
                              confirmText="Hapus bon ini? (koreksi salah input)"
                            >
                              <input type="hidden" name="id" value={b.id} />
                            </ActionForm>
                          )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <StrukBonModal bonId={selectedBonId} onClose={() => setSelectedBonId(null)} />
    </>
  );
}