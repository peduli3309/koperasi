"use client";

import { useEffect, useMemo, useState } from "react";
import { ActionForm } from "@/components/action-form";
import { createClient } from "@/lib/supabase/client";
import { perbaruiPinjaman } from "@/features/pinjaman/actions";
import { formatRupiah } from "@/lib/format";

type Calc = { jumlah_pinjaman_lama: number; sisa_pokok_lama: number; pinalti: number; bon_pokok: number; bon_jasa: number; kewajiban_total: number; dana_diterima: number };
type Sim = { angsuran_pokok: number; jasa_bulanan: number; angsuran_total: number };

export function RefinanceForm({ members, today, tenorMaks, initialMember }: {
  members: { id: string; nama: string; nip: string }[]; today: string; tenorMaks: number; initialMember: string;
}) {
  const supabase = useMemo(() => createClient(), []);
  const [member, setMember] = useState(initialMember);
  const [pokok, setPokok] = useState("");
  const [tenor, setTenor] = useState("");
  const [tanggal, setTanggal] = useState(today);
  const [manual, setManual] = useState("");
  const [calc, setCalc] = useState<Calc | null>(null);
  const [sim, setSim] = useState<Sim | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!member || !tanggal) { setCalc(null); return; }
    let cancelled = false;
    const h = setTimeout(async () => {
      const { data, error } = await supabase.rpc("rpc_preview_refinance", {
        p_member: member, p_pokok_baru: Number(pokok) || 0, p_tanggal: tanggal, p_override: manual === "" ? null : Number(manual),
      });
      if (cancelled) return;
      if (error) { setCalc(null); setErr(error.message); } else { setCalc(data as Calc); setErr(null); }
    }, 300);
    return () => { cancelled = true; clearTimeout(h); };
  }, [member, pokok, tanggal, manual, supabase]);

  useEffect(() => {
    const p = Number(pokok), t = Number(tenor);
    if (!(p > 0) || !(t >= 1)) { setSim(null); return; }
    let cancelled = false;
    const h = setTimeout(async () => {
      const { data } = await supabase.rpc("rpc_simulasi_pinjaman", { p_pokok: p, p_tenor: t });
      if (!cancelled) setSim(data?.[0] ?? null);
    }, 300);
    return () => { cancelled = true; clearTimeout(h); };
  }, [pokok, tenor, supabase]);

  const diterima = calc ? Number(calc.dana_diterima) : 0;
  const kurang = calc !== null && Number(pokok) > 0 && diterima < 0;

  return (
    <ActionForm action={perbaruiPinjaman} submitLabel="Perbarui pinjaman" disabled={!calc || !(Number(pokok) > 0) || !(Number(tenor) >= 1) || kurang || Number(calc?.jumlah_pinjaman_lama) + Number(calc?.bon_pokok) === 0}
      confirmText={`Perbarui pinjaman? Pinjaman lama ditutup dan pinjaman baru ${formatRupiah(Number(pokok))} dicatat. Dana diterima anggota ${formatRupiah(diterima)}.`}>
      <div className="grid gap-4 sm:grid-cols-4">
        <div className="sm:col-span-2"><label className="label" htmlFor="rm">Anggota</label>
          <select id="rm" name="member_id" required value={member} onChange={(e) => setMember(e.target.value)} className="input">
            <option value="" disabled>Pilih anggota</option>
            {members.map((m) => <option key={m.id} value={m.id}>{m.nama} ({m.nip})</option>)}
          </select></div>
        <div><label className="label" htmlFor="rp">Pokok pinjaman baru (Rp)</label><input id="rp" name="pokok_baru" type="number" inputMode="numeric" min={1} required value={pokok} onChange={(e) => setPokok(e.target.value)} className="input" /></div>
        <div><label className="label" htmlFor="rt">Tenor (maks {tenorMaks} bln)</label><input id="rt" name="tenor" type="number" inputMode="numeric" min={1} max={tenorMaks} required value={tenor} onChange={(e) => setTenor(e.target.value)} className="input" /></div>
        <div><label className="label" htmlFor="rd">Tanggal</label><input id="rd" name="tanggal" type="date" required value={tanggal} onChange={(e) => setTanggal(e.target.value)} className="input" /></div>
        <div className="sm:col-span-2"><label className="label" htmlFor="rn">Pinalti manual (Rp, opsional)</label><input id="rn" name="pinalti_nominal" type="number" inputMode="numeric" min={0} value={manual} onChange={(e) => setManual(e.target.value)} placeholder="kosong = hitung otomatis sesuai Pengaturan" className="input" /></div>
      </div>

      <div className="mt-6 max-w-lg" aria-live="polite">
        {err && <p className="text-danger">{err}</p>}
        {calc && (
          <dl className="grid grid-cols-[1fr_auto] gap-y-1.5 text-sm">
            <dt>Pokok pinjaman baru</dt><dd className="text-right tabular-nums">{formatRupiah(Number(pokok) || 0)}</dd>
            <dt className="text-muted">Dikurangi: sisa pokok pinjaman lama</dt><dd className="text-right tabular-nums">{formatRupiah(calc.sisa_pokok_lama)}</dd>
            <dt className="text-muted">Dikurangi: pinalti pelunasan</dt><dd className="text-right tabular-nums">{formatRupiah(calc.pinalti)}</dd>
            <dt className="text-muted">Dikurangi: bon dilunasi</dt><dd className="text-right tabular-nums">{formatRupiah(calc.bon_pokok)}</dd>
            <dt className="text-muted">Dikurangi: jasa bon (jika terlambat)</dt><dd className="text-right tabular-nums">{formatRupiah(calc.bon_jasa)}</dd>
            <dt className="border-t-[3px] border-double border-ink pt-1.5 font-medium">Dana diterima anggota</dt>
            <dd className={`border-t-[3px] border-double border-ink pt-1.5 text-right font-medium tabular-nums ${kurang ? "text-danger" : ""}`}>{formatRupiah(diterima)}</dd>
          </dl>
        )}
        {kurang && <p className="mt-2 text-sm text-danger">Pokok baru lebih kecil dari kewajiban lama ({formatRupiah(Number(calc?.kewajiban_total))}). Perbesar pokok baru.</p>}
        {calc && Number(calc.jumlah_pinjaman_lama) + Number(calc.bon_pokok) === 0 && <p className="mt-2 text-sm text-muted">Anggota ini tidak punya pinjaman atau bon aktif. Gunakan menu Pinjaman baru.</p>}
        {sim && <p className="mt-4 text-sm">Angsuran baru <b className="tabular-nums">{formatRupiah(sim.angsuran_total)}</b> per bulan (pokok {formatRupiah(sim.angsuran_pokok)} + jasa {formatRupiah(sim.jasa_bulanan)}).</p>}
      </div>
    </ActionForm>
  );
}
