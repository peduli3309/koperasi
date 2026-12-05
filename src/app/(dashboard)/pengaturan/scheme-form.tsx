"use client";

import { useState } from "react";
import { MoneyInput } from "@/components/money-input";
import { ActionForm } from "@/components/action-form";
import { createScheme } from "@/features/pengaturan/actions";

export function SchemeForm() {
  const [mode, setMode] = useState("persen");
  return (
    <ActionForm action={createScheme} submitLabel="Buat skema" resetOnSuccess className="border border-line bg-white p-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div><label className="label" htmlFor="sn">Nama skema</label><input id="sn" name="nama" required placeholder="mis. Skema 2026" className="input" /></div>
        <div>
          <label className="label" htmlFor="sm">Mode perhitungan jasa</label>
          <select id="sm" name="mode" value={mode} onChange={(e) => setMode(e.target.value)} className="input">
            <option value="persen">Persentase per bulan</option>
            <option value="kelipatan">Per kelipatan pinjaman</option>
            <option value="range">Per range nominal</option>
          </select>
        </div>
        {mode === "persen" && (
          <div className="sm:col-span-2">
            <label className="label" htmlFor="sp">Persen per bulan dari pokok awal (%)</label>
            <input id="sp" name="persen_per_bulan" type="number" step="0.0001" min="0" className="input max-w-xs" />
            <p className="mt-1 text-sm text-muted">Contoh: 1 → pinjaman Rp10.000.000 berjasa Rp100.000 per bulan (flat).</p>
          </div>
        )}
        {mode === "kelipatan" && (
          <>
            <div><label className="label" htmlFor="sk">Setiap kelipatan (Rp)</label><MoneyInput id="sk" name="kelipatan_nominal" placeholder="1000000" className="input" /></div>
            <div><label className="label" htmlFor="sj">Dikenakan jasa per bulan (Rp)</label><MoneyInput id="sj" name="jasa_per_kelipatan" placeholder="10000" className="input" /></div>
            <p className="text-sm text-muted sm:col-span-2">Sisa kurang dari satu kelipatan dibulatkan ke atas. Contoh: Rp2.500.000 dihitung 3 kelipatan.</p>
          </>
        )}
        {mode === "range" && (
          <div className="sm:col-span-2">
            <label className="label" htmlFor="sr">Range nominal — satu baris per range: awal ; batas atas ; jasa per bulan</label>
            <textarea id="sr" name="ranges" rows={5} className="input font-mono" placeholder={"1000000;5000000;50000\n5000000;10000000;100000\n10000000;;150000"} />
            <p className="mt-1 text-sm text-muted">Awal termasuk, batas atas tidak termasuk (pinjaman tepat Rp5.000.000 masuk range kedua). Batas atas kosong = tanpa batas. Range tidak boleh tumpang tindih.</p>
          </div>
        )}
        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <input type="checkbox" name="activate" /> Aktifkan sekarang (hanya berlaku untuk pinjaman baru)
        </label>
      </div>
    </ActionForm>
  );
}
