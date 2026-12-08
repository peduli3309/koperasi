"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { createClient } from "@/lib/supabase/client";
import { fetchIdentitasStruk, type IdentitasStruk } from "@/lib/struk-identitas";
import { formatRupiah, NAMA_BULAN } from "@/lib/format";

export type StrukPotonganItem = {
  member_id: string;
  nip: string;
  nama: string;
  wajib: number;
  angsuran_pokok: number;
  angsuran_jasa: number;
};

export type BatchMeta = {
  id: string;
  tahun: number;
  bulan: number;
  tanggal: string;
};

type Props = {
  open: boolean;
  onClose: () => void;
  items?: StrukPotonganItem[];
  batch?: BatchMeta | null;
  tahun?: number;
  bulan?: number;
  tanggal?: string;
};

const DEFAULT_IDENTITAS: IdentitasStruk = {
  namaKoperasi: "Koperasi Pegawai",
  namaBendahara: "Petugas Koperasi",
};

export function StrukPotonganModal({
  open,
  onClose,
  items: directItems,
  batch,
  tahun: propTahun,
  bulan: propBulan,
}: Props) {
  const [mounted, setMounted] = useState(false);
  const [items, setItems] = useState<StrukPotonganItem[]>(directItems ?? []);
  const [identitas, setIdentitas] = useState<IdentitasStruk>(DEFAULT_IDENTITAS);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const tahun = batch?.tahun ?? propTahun ?? new Date().getFullYear();
  const bulan = batch?.bulan ?? propBulan ?? 1;

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;

    let active = true;
    fetchIdentitasStruk().then((res) => {
      if (active && res) setIdentitas(res);
    });

    if (batch?.id) {
      setLoading(true);
      setErrorMsg(null);
      setItems([]);

      const supabase = createClient();

      Promise.all([
        supabase
          .from("capital_transactions")
          .select("member_id, nominal, members!inner(nama, nip)")
          .eq("batch_id", batch.id)
          .eq("jenis", "simpanan_wajib"),
        supabase
          .from("loan_payments")
          .select("pokok_dibayar, jasa_dibayar, loans!inner(member_id, members!inner(nama, nip))")
          .eq("batch_id", batch.id)
          .eq("jenis", "angsuran"),
      ]).then(([capRes, loanRes]) => {
        if (!active) return;
        setLoading(false);

        if (capRes.error || loanRes.error) {
          setErrorMsg(
            capRes.error?.message || loanRes.error?.message || "Gagal memuat rincian batch."
          );
          return;
        }

        const map = new Map<string, StrukPotonganItem>();

        type CapRow = {
          member_id: string;
          nominal: number | string;
          members: { nama: string; nip: string } | { nama: string; nip: string }[];
        };
        for (const r of (capRes.data ?? []) as unknown as CapRow[]) {
          const mem = Array.isArray(r.members) ? r.members[0] : r.members;
          const cur = map.get(r.member_id) ?? {
            member_id: r.member_id,
            nip: mem?.nip ?? "-",
            nama: mem?.nama ?? "-",
            wajib: 0,
            angsuran_pokok: 0,
            angsuran_jasa: 0,
          };
          cur.wajib += Number(r.nominal ?? 0);
          map.set(r.member_id, cur);
        }

        type LoanPayRow = {
          pokok_dibayar: number | string;
          jasa_dibayar: number | string;
          loans:
            | {
                member_id: string;
                members: { nama: string; nip: string } | { nama: string; nip: string }[];
              }
            | {
                member_id: string;
                members: { nama: string; nip: string } | { nama: string; nip: string }[];
              }[];
        };
        for (const r of (loanRes.data ?? []) as unknown as LoanPayRow[]) {
          const loan = Array.isArray(r.loans) ? r.loans[0] : r.loans;
          if (!loan) continue;
          const mem = Array.isArray(loan.members) ? loan.members[0] : loan.members;
          const mid = loan.member_id;
          const cur = map.get(mid) ?? {
            member_id: mid,
            nip: mem?.nip ?? "-",
            nama: mem?.nama ?? "-",
            wajib: 0,
            angsuran_pokok: 0,
            angsuran_jasa: 0,
          };
          cur.angsuran_pokok += Number(r.pokok_dibayar ?? 0);
          cur.angsuran_jasa += Number(r.jasa_dibayar ?? 0);
          map.set(mid, cur);
        }

        const sorted = Array.from(map.values()).sort((a, b) =>
          a.nama.localeCompare(b.nama, "id")
        );
        setItems(sorted);
      });
    } else {
      setItems(directItems ?? []);
      setErrorMsg(null);
      setLoading(false);
    }

    return () => {
      active = false;
    };
  }, [open, batch, directItems]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!mounted || !open) return null;

  return createPortal(
    <div
      className="struk-print-portal fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 print:static print:block print:bg-transparent print:p-0"
      role="dialog"
      aria-modal="true"
      aria-label="Struk Potongan Gaji"
      onClick={onClose}
    >
      <div
        className="struk-print-root max-h-[90vh] w-full max-w-5xl overflow-y-auto border border-line bg-white p-6 text-sm text-ink shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="no-print mb-4 flex items-center justify-between gap-2 border-b border-line pb-3">
          <span className="font-medium">
            Struk Potongan Gaji · {NAMA_BULAN[bulan - 1]} {tahun} ({items.length} anggota)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              disabled={loading || items.length === 0}
              className="btn-primary text-xs"
            >
              Cetak struk ({items.length})
            </button>
            <button type="button" onClick={onClose} className="btn-quiet text-xs">
              Tutup
            </button>
          </div>
        </div>

        {loading && <p className="py-8 text-center text-muted">Memuat rincian anggota…</p>}
        {errorMsg && <p className="py-8 text-center text-danger">{errorMsg}</p>}
        {!loading && !errorMsg && items.length === 0 && (
          <p className="py-8 text-center text-muted">Tidak ada data rincian anggota.</p>
        )}

        {!loading && !errorMsg && items.length > 0 && (
          <div className="struk-print-grid grid gap-4 md:grid-cols-3">
            {items.map((item) => {
              const wajib = Number(item.wajib);
              const pokok = Number(item.angsuran_pokok);
              const jasa = Number(item.angsuran_jasa);
              const totalPotong = wajib + pokok + jasa;

              return (
                <article
                  key={item.member_id}
                  className="struk-card flex flex-col justify-between border border-dashed border-line bg-white p-4 text-xs text-ink"
                >
                  <div>
                    <header className="border-b border-dashed border-line pb-2 text-center">
                      <p className="text-[10px] font-medium uppercase tracking-wider text-muted">
                        {identitas.namaKoperasi}
                      </p>
                      <h2 className="mt-0.5 font-display text-sm font-semibold">
                        Bukti Potongan Gaji
                      </h2>
                      <p className="text-[11px] text-muted">
                        {NAMA_BULAN[bulan - 1]} {tahun}
                      </p>
                    </header>

                    <dl className="mt-3 space-y-1">
                      <div className="flex justify-between gap-2">
                        <dt className="text-muted">Anggota</dt>
                        <dd className="text-right font-medium">{item.nama}</dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="text-muted">NIP</dt>
                        <dd className="tabular-nums">{item.nip || "-"}</dd>
                      </div>
                    </dl>

                    <div className="mt-2.5 space-y-1 border-t border-line pt-2">
                      <div className="flex justify-between gap-2">
                        <dt className="text-muted">Simpanan Wajib</dt>
                        <dd className="tabular-nums">{formatRupiah(wajib)}</dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="text-muted">Angsuran Pokok</dt>
                        <dd className="tabular-nums">{formatRupiah(pokok)}</dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="text-muted">Jasa Pinjaman</dt>
                        <dd className="tabular-nums">{formatRupiah(jasa)}</dd>
                      </div>
                      <div className="flex justify-between gap-2 border-t border-line pt-1.5 font-semibold">
                        <dt>Total Dipotong</dt>
                        <dd className="tabular-nums">{formatRupiah(totalPotong)}</dd>
                      </div>
                    </div>
                  </div>

                  <div className="mt-5 grid grid-cols-2 gap-4 pt-2 text-center text-[11px]">
                    <div>
                      <p className="text-muted">Anggota</p>
                      <div className="mt-8 border-b border-line" />
                      <p className="mt-1 truncate">{item.nama}</p>
                    </div>
                    <div>
                      <p className="text-muted">Bendahara</p>
                      <div className="mt-8 border-b border-line" />
                      <p className="mt-1 truncate">{identitas.namaBendahara}</p>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}