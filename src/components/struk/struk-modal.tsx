"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { createClient } from "@/lib/supabase/client";
import { fetchIdentitasStruk, type IdentitasStruk } from "@/lib/struk-identitas";
import { StrukBon, type StrukBonData } from "@/components/struk/struk-bon";

type Props = {
  bonId: string | null;
  onClose: () => void;
};

const DEFAULT_IDENTITAS: IdentitasStruk = {
  namaKoperasi: "Koperasi Pegawai",
  namaBendahara: "Petugas Koperasi",
};

export function StrukBonModal({ bonId, onClose }: Props) {
  const [mounted, setMounted] = useState(false);
  const [data, setData] = useState<StrukBonData | null>(null);
  const [identitas, setIdentitas] = useState<IdentitasStruk>(DEFAULT_IDENTITAS);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!bonId) {
      setData(null);
      setErrorMsg(null);
      setIdentitas(DEFAULT_IDENTITAS);
      return;
    }

    let active = true;
    setLoading(true);
    setErrorMsg(null);

    const supabase = createClient();

    Promise.all([
      supabase
        .from("v_bons")
        .select(
          "id,nama,nip,nominal,pokok_terbayar,sisa,jasa_dibayar,biaya_jasa,tanggal_pinjam,tanggal_jatuh_tempo,status,catatan"
        )
        .eq("id", bonId)
        .maybeSingle(),
      fetchIdentitasStruk(),
    ]).then(([bonRes, idRes]) => {
      if (!active) return;
      setLoading(false);

      if (idRes) {
        setIdentitas(idRes);
      }

      if (bonRes.error) {
        setErrorMsg(bonRes.error.message || "Gagal memuat data struk.");
        return;
      }
      if (!bonRes.data) {
        setErrorMsg("Data bon tidak ditemukan.");
        return;
      }
      setData(bonRes.data as StrukBonData);
    });

    return () => {
      active = false;
    };
  }, [bonId]);

  useEffect(() => {
    if (!bonId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [bonId, onClose]);

  if (!mounted || !bonId) return null;

  return createPortal(
    <div
      className="struk-print-portal fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 print:static print:block print:bg-transparent print:p-0"
      role="dialog"
      aria-modal="true"
      aria-label="Struk Bon"
      onClick={onClose}
    >
      <div
        className="struk-print-root max-h-[90vh] w-full max-w-md overflow-y-auto border border-line bg-white p-6 text-sm text-ink shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Toolbar modal tidak ikut tercetak */}
        <div className="no-print mb-4 flex items-center justify-between gap-2 border-b border-line pb-3">
          <span className="font-medium">Bukti Transaksi Bon</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              disabled={loading || !data}
              className="btn-primary text-xs"
            >
              Cetak struk
            </button>
            <button type="button" onClick={onClose} className="btn-quiet text-xs">
              Tutup
            </button>
          </div>
        </div>

        {loading && <p className="py-8 text-center text-muted">Memuat struk…</p>}
        {errorMsg && <p className="py-8 text-center text-danger">{errorMsg}</p>}
        {!loading && !errorMsg && data && (
          <div className="struk-print-grid grid gap-4 md:grid-cols-1">
            <article className="struk-card flex flex-col justify-between border border-dashed border-line bg-white p-4 text-xs text-ink">
              <div>
                <header className="border-b border-dashed border-line pb-2 text-center">
                  <p className="text-[10px] font-medium uppercase tracking-wider text-muted">
                    {identitas.namaKoperasi}
                  </p>
                  <h2 className="mt-0.5 font-display text-sm font-semibold">
                    Bukti Transaksi Bon
                  </h2>
                  <p className="text-[11px] text-muted">Pinjaman Jangka Pendek Anggota</p>
                </header>

                <div className="py-3">
                  <StrukBon data={data} />
                </div>

                <div className="mt-4 grid grid-cols-2 gap-4 pt-2 text-center text-[11px]">
                  <div>
                    <p className="text-muted">Peminjam</p>
                    <div className="mt-8 border-b border-line" />
                    <p className="mt-1 truncate">{data.nama}</p>
                  </div>
                  <div>
                    <p className="text-muted">Bendahara</p>
                    <div className="mt-8 border-b border-line" />
                    <p className="mt-1 truncate">{identitas.namaBendahara}</p>
                  </div>
                </div>
              </div>

              <footer className="mt-3 border-t border-dashed border-line pt-2 text-[11px] text-muted">
                <p>Simpan struk ini sebagai tanda bukti transaksi resmi koperasi.</p>
              </footer>
            </article>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}