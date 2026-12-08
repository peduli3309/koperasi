"use client";

import { useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { formatRupiah, formatTanggal, NAMA_BULAN } from "@/lib/format";
import { useResultModal } from "@/components/result-modal";

type Loan = { sumber: string; tanggal_mulai: string; pokok_awal: number; tenor: number; bulan_terbayar: number; cicilan_ke: number; sisa_bulan: number; angsuran_pokok: number; jasa_bulanan: number; angsuran_total: number; sisa_pokok: number; sisa_jasa: number; pokok_terbayar: number; jasa_terbayar: number };
type Result = {
  ok: boolean; error?: string; nama?: string; tahun?: number;
  modal?: Record<string, number> | null;
  pinjaman?: Loan[];
  riwayat?: { tanggal: string; jenis: string; periode_bulan: number | null; pokok_dibayar: number; jasa_dibayar: number; pinalti_jasa: number }[];
  bon?: { nominal: number; terbayar: number; sisa: number; jatuh_tempo: string; status: string; jasa_jika_terlambat: number }[];
  tagihan?: { jenis: string; bulan: number | null; tahun: number; nominal: number }[];
};

const MODAL_ROWS: [string, string][] = [
  ["modal_awal", "Modal awal tahun"], ["simpanan_pokok", "Simpanan pokok (tahun ini)"], ["simpanan_wajib", "Simpanan wajib (tahun ini)"],
  ["simpanan_sukarela", "Simpanan sukarela"], ["tambahan_modal", "Tambahan modal"], ["pengambilan_modal", "Pengambilan modal"],
];

const H2 = ({ children }: { children: React.ReactNode }) => <h2 className="font-display mb-3 border-b border-line pb-1 text-lg font-semibold">{children}</h2>;

export function CekSaldoForm() {
  const supabase = useMemo(() => createClient(), []);
  const modal = useResultModal();
  const [nip, setNip] = useState("");
  const [pin, setPin] = useState("");
  const [loading, setLoading] = useState(false);
  const [res, setRes] = useState<Result | null>(null);
  const [showPinForm, setShowPinForm] = useState(false);
  const [pinLama, setPinLama] = useState("");
  const [pinBaru, setPinBaru] = useState("");
  const [pinKonfirm, setPinKonfirm] = useState("");
  const [pinSaving, setPinSaving] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    const { data, error } = await supabase.rpc("rpc_cek_saldo", { p_nip: nip.trim(), p_pin: pin });
    setLoading(false);
    setPin("");
    setRes(error ? { ok: false, error: "Layanan sedang bermasalah. Coba lagi nanti." } : (data as Result));
  }

  async function submitUbahPin(e: React.FormEvent) {
    e.preventDefault();
    if (!nip.trim()) {
      modal?.showResult({ ok: false, message: "Isi NIP terlebih dahulu." });
      return;
    }
    if (pinBaru.length !== 6) {
      modal?.showResult({ ok: false, message: "PIN baru harus 6 digit angka." });
      return;
    }
    if (pinBaru !== pinKonfirm) {
      modal?.showResult({ ok: false, message: "Konfirmasi PIN baru tidak cocok." });
      return;
    }
    if (pinBaru === pinLama) {
      modal?.showResult({ ok: false, message: "PIN baru tidak boleh sama dengan PIN lama." });
      return;
    }
    setPinSaving(true);
    const { data, error } = await supabase.rpc("rpc_ubah_pin_mandiri", {
      p_nip: nip.trim(),
      p_pin_lama: pinLama,
      p_pin_baru: pinBaru,
    });
    setPinSaving(false);
    if (error) {
      modal?.showResult({ ok: false, message: "Layanan sedang bermasalah. Coba lagi nanti." });
      return;
    }
    const r = data as { ok: boolean; message?: string; error?: string };
    if (r.ok) {
      setPinLama("");
      setPinBaru("");
      setPinKonfirm("");
      setShowPinForm(false);
      modal?.showResult({ ok: true, message: r.message ?? "PIN berhasil diubah." });
    } else {
      modal?.showResult({ ok: false, message: r.error ?? "Gagal mengubah PIN." });
    }
  }

  const tagihanTotal = res?.tagihan?.reduce((a, t) => a + Number(t.nominal), 0) ?? 0;

  return (
    <div>
      <form onSubmit={submit} className="grid max-w-md gap-4">
        <div><label className="label" htmlFor="nip">NIP</label><input id="nip" value={nip} onChange={(e) => setNip(e.target.value)} required autoComplete="off" className="input" /></div>
        <div><label className="label" htmlFor="pin">PIN (6 digit)</label><input id="pin" type="password" inputMode="numeric" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} required autoComplete="off" className="input" /></div>
        <div className="flex flex-wrap items-center gap-3">
          <button disabled={loading || pin.length !== 6} className="btn-primary">{loading ? "Memeriksa…" : "Lihat saldo"}</button>
          <button type="button" onClick={() => setShowPinForm((v) => !v)} className="btn-quiet">
            {showPinForm ? "Tutup ubah PIN" : "Ganti PIN"}
          </button>
        </div>
        <p className="text-sm text-muted">Belum punya PIN? Minta kepada Bendahara. Jangan membagikan PIN Anda.</p>
      </form>

      {showPinForm && (
        <form onSubmit={submitUbahPin} className="mt-6 grid max-w-md gap-3 border border-line bg-white p-4">
          <p className="font-display text-base font-semibold">Ganti PIN Mandiri</p>
          <p className="text-xs text-muted">Pastikan NIP di atas sudah terisi dengan benar, lalu masukkan PIN lama dan PIN baru (6 digit angka).</p>
          <div>
            <label className="label" htmlFor="pin-lama">PIN lama (6 digit)</label>
            <input id="pin-lama" type="password" inputMode="numeric" maxLength={6} value={pinLama} onChange={(e) => setPinLama(e.target.value.replace(/\D/g, ""))} required autoComplete="off" className="input" />
          </div>
          <div>
            <label className="label" htmlFor="pin-baru">PIN baru (6 digit)</label>
            <input id="pin-baru" type="password" inputMode="numeric" maxLength={6} value={pinBaru} onChange={(e) => setPinBaru(e.target.value.replace(/\D/g, ""))} required autoComplete="off" className="input" />
          </div>
          <div>
            <label className="label" htmlFor="pin-konfirm">Ulangi PIN baru</label>
            <input id="pin-konfirm" type="password" inputMode="numeric" maxLength={6} value={pinKonfirm} onChange={(e) => setPinKonfirm(e.target.value.replace(/\D/g, ""))} required autoComplete="off" className="input" />
          </div>
          <div className="pt-1">
            <button disabled={pinSaving || !nip.trim() || pinLama.length !== 6 || pinBaru.length !== 6 || pinKonfirm.length !== 6} className="btn-primary">
              {pinSaving ? "Menyimpan…" : "Simpan PIN baru"}
            </button>
          </div>
        </form>
      )}

      <div className="mt-10" aria-live="polite">
        {res && !res.ok && <p role="alert" className="text-danger">{res.error}</p>}
        {res?.ok && (
          <div className="space-y-10">
            <p className="font-display text-2xl font-semibold">{res.nama}</p>

            {tagihanTotal > 0 && (
              <section>
                <H2>Tagihan setoran</H2>
                <p className="text-sm">Anda masih memiliki tagihan setoran awal <b className="tabular-nums text-danger">{formatRupiah(tagihanTotal)}</b> ({res.tagihan!.length} item). Hubungi Bendahara untuk pembayaran.</p>
              </section>
            )}

            <section>
              <H2>Pinjaman</H2>
              {res.pinjaman?.length ? res.pinjaman.map((l, i) => {
                const persen = Math.min(100, Math.round((l.bulan_terbayar / l.tenor) * 100));
                return (
                  <div key={i} className="mb-6 max-w-xl">
                    <p className="text-sm text-muted">{l.sumber === "migrasi" ? "Pinjaman berjalan (saldo awal koperasi)" : `Mulai ${formatTanggal(l.tanggal_mulai)}`}</p>
                    <p className="font-display text-xl font-semibold">Cicilan ke-{l.cicilan_ke} dari {l.tenor}</p>
                    <div className="my-2 h-2 bg-line" role="progressbar" aria-valuenow={persen} aria-valuemin={0} aria-valuemax={100} aria-label="Kemajuan angsuran"><div className="h-2 bg-brand" style={{ width: `${persen}%` }} /></div>
                    <p className="mb-3 text-sm text-muted">{l.bulan_terbayar} bulan sudah dibayar · {l.sisa_bulan} bulan lagi</p>
                    <dl className="grid grid-cols-[1fr_auto] gap-y-1.5 text-sm">
                      <dt>{l.sumber === "migrasi" ? "Pokok saat pencatatan awal" : "Pokok pinjaman"}</dt><dd className="text-right tabular-nums">{formatRupiah(l.pokok_awal)}</dd>
                      <dt>Angsuran pokok per bulan</dt><dd className="text-right tabular-nums">{formatRupiah(l.angsuran_pokok)}</dd>
                      <dt>Jasa per bulan</dt><dd className="text-right tabular-nums">{formatRupiah(l.jasa_bulanan)}</dd>
                      <dt className="font-medium">Angsuran per bulan</dt><dd className="text-right font-medium tabular-nums">{formatRupiah(l.angsuran_total)}</dd>
                      <dt className="border-t border-line pt-1.5">Pokok sudah dibayar</dt><dd className="border-t border-line pt-1.5 text-right tabular-nums">{formatRupiah(l.pokok_terbayar)}</dd>
                      <dt>Sisa pokok</dt><dd className="text-right tabular-nums">{formatRupiah(l.sisa_pokok)}</dd>
                      <dt>Sisa jasa jika sampai lunas</dt><dd className="text-right tabular-nums">{formatRupiah(l.sisa_jasa)}</dd>
                    </dl>
                  </div>
                );
              }) : <p className="text-sm text-muted">Tidak ada pinjaman berjalan.</p>}
              {res.riwayat && res.riwayat.length > 0 && (
                <div className="max-w-xl">
                  <p className="mb-1 text-sm font-medium">Pembayaran terakhir</p>
                  <table className="w-full text-left text-sm"><tbody>
                    {res.riwayat.map((r, i) => (
                      <tr key={i} className="border-b border-line">
                        <td className="py-1 pr-3 whitespace-nowrap">{formatTanggal(r.tanggal)}</td>
                        <td className="py-1 pr-3">{r.jenis === "pelunasan" ? "Pelunasan" : `Angsuran ${r.periode_bulan ? NAMA_BULAN[r.periode_bulan - 1] : ""}`}</td>
                        <td className="py-1 text-right tabular-nums">{formatRupiah(Number(r.pokok_dibayar) + Number(r.jasa_dibayar) + Number(r.pinalti_jasa))}</td>
                      </tr>
                    ))}
                  </tbody></table>
                </div>
              )}
            </section>

            <section>
              <H2>Bon</H2>
              {res.bon?.length ? res.bon.map((b, i) => (
                <p key={i} className="mb-1 text-sm">Sisa <b className="tabular-nums">{formatRupiah(b.sisa)}</b>{Number(b.terbayar) > 0 && ` (dari ${formatRupiah(b.nominal)})`} · jatuh tempo {formatTanggal(b.jatuh_tempo)}
                  {b.status === "jatuh_tempo" ? <span className="ml-2 text-danger">sudah jatuh tempo, dikenakan jasa {formatRupiah(b.jasa_jika_terlambat)}</span> : null}</p>
              )) : <p className="text-sm text-muted">Tidak ada bon aktif.</p>}
            </section>

            <section>
              <H2>Simpanan tahun {res.tahun}</H2>
              {res.modal ? (
                <dl className="grid max-w-md grid-cols-[1fr_auto] gap-y-1.5 text-sm">
                  {MODAL_ROWS.map(([k, label]) => <div key={k} className="contents"><dt>{label}</dt><dd className="text-right tabular-nums">{formatRupiah(res.modal![k])}</dd></div>)}
                  <dt className="border-t-[3px] border-double border-ink pt-1.5 font-medium">Modal saat ini</dt>
                  <dd className="border-t-[3px] border-double border-ink pt-1.5 text-right font-medium tabular-nums">{formatRupiah(res.modal.modal_berjalan)}</dd>
                </dl>
              ) : <p className="text-sm text-muted">Belum ada data simpanan.</p>}
              <p className="mt-2 text-sm text-muted">SHU tahun berjalan dibagikan saat Tutup Buku dan belum termasuk di sini.</p>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
