"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { formatRupiah } from "@/lib/format";

type Sim = { mode_jasa: string; jasa_bulanan: number; angsuran_pokok: number; angsuran_total: number; total_jasa: number; total_bayar: number };

export function Calculator() {
  const supabase = useMemo(() => createClient(), []);
  const [pokok, setPokok] = useState("");   // hanya digit
  const [tenor, setTenor] = useState("");
  const [sim, setSim] = useState<Sim | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    const p = Number(pokok), t = Number(tenor);
    if (!(p > 0) || !(t >= 1)) { setSim(null); setErr(null); return; }
    let cancelled = false;
    const h = setTimeout(async () => {
      const { data, error } = await supabase.rpc("rpc_simulasi_pinjaman", { p_pokok: p, p_tenor: t });
      if (cancelled) return;
      if (error) { setSim(null); setErr(error.message.replace(/^.*?(Input|Skema|Nominal)/, "$1")); }
      else { setSim(data?.[0] ?? null); setErr(null); }
    }, 300);
    return () => { cancelled = true; clearTimeout(h); };
  }, [pokok, tenor, supabase]);

  return (
    <div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="c-pokok">Jumlah pinjaman (Rp)</label>
          <input id="c-pokok" inputMode="numeric" autoComplete="off" placeholder="mis. 10.000.000" className="input"
            value={pokok ? Number(pokok).toLocaleString("id-ID") : ""} onChange={(e) => setPokok(e.target.value.replace(/\D/g, "").slice(0, 12))} />
        </div>
        <div>
          <label className="label" htmlFor="c-tenor">Lama angsuran (bulan)</label>
          <input id="c-tenor" inputMode="numeric" autoComplete="off" placeholder="mis. 36" className="input"
            value={tenor} onChange={(e) => setTenor(e.target.value.replace(/\D/g, "").slice(0, 3))} />
        </div>
      </div>

      <div className="mt-8 min-h-48" aria-live="polite">
        {err && <p className="text-danger">{err}</p>}
        {!sim && !err && <p className="text-muted">Isi jumlah pinjaman dan lama angsuran untuk melihat perkiraan angsuran.</p>}
        {sim && (
          <div>
            <p className="text-sm text-muted">Angsuran per bulan</p>
            <p className="font-display text-4xl font-semibold tabular-nums">{formatRupiah(sim.angsuran_total)}</p>
            <dl className="mt-5 grid max-w-md grid-cols-[1fr_auto] gap-y-1.5 text-sm">
              <dt>Angsuran pokok</dt><dd className="text-right tabular-nums">{formatRupiah(sim.angsuran_pokok)}</dd>
              <dt>Jasa per bulan</dt><dd className="text-right tabular-nums">{formatRupiah(sim.jasa_bulanan)}</dd>
              <dt className="border-t border-line pt-1.5">Total jasa selama {tenor} bulan</dt><dd className="border-t border-line pt-1.5 text-right tabular-nums">{formatRupiah(sim.total_jasa)}</dd>
              <dt className="border-t-[3px] border-double border-ink pt-1.5 font-medium">Total dibayar</dt><dd className="border-t-[3px] border-double border-ink pt-1.5 text-right font-medium tabular-nums">{formatRupiah(sim.total_bayar)}</dd>
            </dl>
            <p className="mt-4 text-sm text-muted">Perkiraan berdasarkan skema jasa yang berlaku saat ini. Angka final ditetapkan Bendahara saat pinjaman dicatat.</p>
          </div>
        )}
      </div>
    </div>
  );
}
