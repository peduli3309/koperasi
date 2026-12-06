"use client";

import { useEffect, useState, useTransition } from "react";
import { processMemberExit } from "@/features/simpanan/actions";
import type { ActionResult } from "@/lib/action-result";
import { formatRupiah, formatTanggal } from "@/lib/format";

export type ExitMemberOption = {
  id: string;
  nip: string;
  nama: string;
};

export type ExitCapitalDetail = {
  member_id: string;
  tahun: number;
  nama: string;
  status: string;
  modal_awal: number;
  simpanan_pokok: number;
  simpanan_wajib: number;
  simpanan_sukarela: number;
  tambahan_modal: number;
  pengambilan_modal: number;
  modal_dikembalikan: number;
  modal_sebelum_shu: number;
};

type Props = {
  members: ExitMemberOption[];
  capitals: ExitCapitalDetail[];
  defaultDate: string;
};

export function MemberExitSection({ members, capitals, defaultDate }: Props) {
  const [memberId, setMemberId] = useState("");
  const [tanggal, setTanggal] = useState(defaultDate);
  const [catatan, setCatatan] = useState("");
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<ActionResult | null>(null);
  const [pending, startTransition] = useTransition();

  const tahunKeluar = tanggal ? Number(tanggal.slice(0, 4)) : NaN;
  const selectedMember = members.find((m) => m.id === memberId) ?? null;
  const detail =
    memberId && !Number.isNaN(tahunKeluar)
      ? capitals.find((c) => c.member_id === memberId && Number(c.tahun) === tahunKeluar) ?? null
      : null;

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !pending) setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, pending]);

  const handleOpenModal = (e: React.FormEvent) => {
    e.preventDefault();
    setResult(null);
    if (!memberId) {
      setResult({ ok: false, message: "Pilih anggota terlebih dahulu." });
      return;
    }
    if (!tanggal) {
      setResult({ ok: false, message: "Pilih tanggal keluar terlebih dahulu." });
      return;
    }
    setOpen(true);
  };

  const handleConfirm = () => {
    const fd = new FormData();
    fd.set("member_id", memberId);
    fd.set("tanggal", tanggal);
    fd.set("catatan", catatan);

    startTransition(async () => {
      const res = await processMemberExit(fd);
      setResult(res);
      if (res.ok) {
        setOpen(false);
        setMemberId("");
        setCatatan("");
      }
    });
  };

  const rows: { label: string; value: number; negative?: boolean }[] = detail
    ? [
        { label: "Modal awal", value: Number(detail.modal_awal) },
        { label: "Simpanan pokok", value: Number(detail.simpanan_pokok) },
        { label: "Simpanan wajib", value: Number(detail.simpanan_wajib) },
        { label: "Simpanan sukarela", value: Number(detail.simpanan_sukarela) },
        { label: "Tambahan modal", value: Number(detail.tambahan_modal) },
        { label: "Pengambilan modal", value: Number(detail.pengambilan_modal), negative: true },
        { label: "Modal dikembalikan sebelumnya", value: Number(detail.modal_dikembalikan), negative: true },
      ]
    : [];

  const totalKembali = Number(detail?.modal_sebelum_shu ?? 0);

  return (
    <>
      <form onSubmit={handleOpenModal} className="border border-line bg-white p-4">
        <div className="grid max-w-3xl gap-4 sm:grid-cols-3">
          <div>
            <label className="label" htmlFor="exit-member">Anggota</label>
            <select
              id="exit-member"
              value={memberId}
              onChange={(e) => setMemberId(e.target.value)}
              required
              className="input"
            >
              <option value="" disabled>Pilih anggota</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>{m.nama} ({m.nip})</option>
              ))}
            </select>
          </div>

          <div>
            <label className="label" htmlFor="ek">Tanggal keluar</label>
            <input
              id="ek"
              type="date"
              value={tanggal}
              onChange={(e) => setTanggal(e.target.value)}
              required
              className="input"
            />
          </div>

          <div>
            <label className="label" htmlFor="ec">Catatan</label>
            <input
              id="ec"
              type="text"
              value={catatan}
              onChange={(e) => setCatatan(e.target.value)}
              className="input"
            />
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button type="submit" disabled={pending} className="btn-quiet text-danger">
            {pending ? "Memproses…" : "Proses anggota keluar"}
          </button>
          {result && (
            <p role="status" className={`text-sm ${result.ok ? "text-ok" : "text-danger"}`}>
              {result.message}
            </p>
          )}
        </div>
      </form>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="exit-modal-title"
          onClick={() => !pending && setOpen(false)}
        >
          <div
            className="w-full max-w-lg border border-line bg-white p-6 shadow-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 id="exit-modal-title" className="font-display text-lg font-semibold">
              Rincian Dana Dikembalikan
            </h3>
            <p className="mt-1 text-sm text-muted">
              Anggota: <span className="font-medium text-ink">{selectedMember?.nama ?? detail?.nama}</span>
              {" · "}Tanggal keluar: <span className="font-medium text-ink">{formatTanggal(tanggal)}</span>
            </p>

            {detail ? (
              <div className="mt-4">
                <table className="w-full text-sm">
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.label} className="border-b border-line">
                        <td className="py-1.5 pr-3 text-muted">{r.label}</td>
                        <td className={`py-1.5 text-right tabular-nums ${r.negative && r.value > 0 ? "text-danger" : ""}`}>
                          {r.negative && r.value > 0 ? `-${formatRupiah(r.value)}` : formatRupiah(r.value)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-ink font-semibold">
                      <td className="pt-2.5 pr-3">Total dana dikembalikan</td>
                      <td className="pt-2.5 text-right tabular-nums">{formatRupiah(totalKembali)}</td>
                    </tr>
                  </tfoot>
                </table>

                {totalKembali <= 0 && (
                  <p className="mt-3 border-l-2 border-danger bg-amber/5 px-3 py-2 text-xs text-danger">
                    Saldo modal sebelum SHU untuk tahun {tahunKeluar} adalah {formatRupiah(totalKembali)}. Proses keluar akan ditolak jika tidak ada modal untuk dikembalikan.
                  </p>
                )}
              </div>
            ) : (
              <p className="mt-4 text-sm text-danger">
                Data rekap modal untuk anggota ini pada tahun {tahunKeluar} tidak ditemukan.
              </p>
            )}

            {catatan.trim() && (
              <p className="mt-3 text-xs text-muted">
                Catatan: <span className="text-ink">{catatan.trim()}</span>
              </p>
            )}

            <p className="mt-4 text-xs text-muted">
              Status anggota akan diubah menjadi <span className="font-medium text-ink">keluar</span> dan tindakan ini tidak dapat dibatalkan.
            </p>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={pending}
                onClick={() => setOpen(false)}
                className="btn-quiet"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={pending || !detail || totalKembali <= 0}
                onClick={handleConfirm}
                className="btn-primary"
              >
                {pending ? "Memproses…" : "Konfirmasi & proses keluar"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}