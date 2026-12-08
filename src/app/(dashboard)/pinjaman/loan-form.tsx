"use client";

import { useEffect, useMemo, useState } from "react";
import { MoneyInput } from "@/components/money-input";
import { ActionForm } from "@/components/action-form";
import { createClient } from "@/lib/supabase/client";
import { createLoan } from "@/features/pinjaman/actions";
import { formatRupiah } from "@/lib/format";

type Sim = {
  jasa_bulanan: number;
  angsuran_pokok: number;
  angsuran_total: number;
  total_jasa: number;
  total_bayar: number;
};

type Props = {
  members: { id: string; nama: string; nip: string }[];
  tenorMaks: number;
  today: string;
  onCreated?: (loanId: string) => void;
};

export function LoanForm({ members, tenorMaks, today, onCreated }: Props) {
  const supabase = useMemo(() => createClient(), []);
  const [pokok, setPokok] = useState("");
  const [tenor, setTenor] = useState("");
  const [sim, setSim] = useState<Sim | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    const p = Number(pokok),
      t = Number(tenor);
    if (!(p > 0) || !(t >= 1)) {
      setSim(null);
      setErr(null);
      return;
    }
    let cancelled = false;
    const h = setTimeout(async () => {
      const { data, error } = await supabase.rpc("rpc_simulasi_pinjaman", {
        p_pokok: p,
        p_tenor: t,
      });
      if (cancelled) return;
      if (error) {
        setSim(null);
        setErr(error.message);
      } else {
        setSim(data?.[0] ?? null);
        setErr(null);
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(h);
    };
  }, [pokok, tenor, supabase]);

  return (
    <ActionForm
      action={async (fd) => {
        const res = await createLoan(fd);
        if (res.ok && res.id) {
          onCreated?.(res.id);
        }
        return res;
      }}
      submitLabel="Catat pinjaman"
      resetOnSuccess
      onSuccess={() => {
        setPokok("");
        setTenor("");
      }}
      className="border border-line bg-white p-4"
    >
      <div className="grid gap-4 sm:grid-cols-4">
        <div className="sm:col-span-2">
          <label className="label">Anggota</label>
          <select name="member_id" required defaultValue="" className="input" aria-label="Anggota">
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
          <label className="label" htmlFor="lp">
            Pokok (Rp)
          </label>
          <MoneyInput id="lp" name="pokok" required value={pokok} onValueChange={setPokok} />
        </div>
        <div>
          <label className="label" htmlFor="lt">
            Tenor (maks {tenorMaks} bln)
          </label>
          <input
            id="lt"
            name="tenor"
            type="number"
            min={1}
            max={tenorMaks}
            required
            value={tenor}
            onChange={(e) => setTenor(e.target.value)}
            className="input"
          />
        </div>
        <div>
          <label className="label" htmlFor="lm">
            Tanggal mulai
          </label>
          <input
            id="lm"
            name="tanggal_mulai"
            type="date"
            defaultValue={today}
            required
            className="input"
          />
        </div>
      </div>
      <div className="mt-3 min-h-10 text-sm" aria-live="polite">
        {err && <p className="text-danger">{err}</p>}
        {sim && (
          <p>
            Angsuran per bulan <b className="tabular-nums">{formatRupiah(sim.angsuran_total)}</b>{" "}
            (pokok {formatRupiah(sim.angsuran_pokok)} + jasa {formatRupiah(sim.jasa_bulanan)}).
            Total jasa {formatRupiah(sim.total_jasa)}. Jasa dan angsuran dibekukan saat pinjaman
            dicatat.
          </p>
        )}
      </div>
    </ActionForm>
  );
}