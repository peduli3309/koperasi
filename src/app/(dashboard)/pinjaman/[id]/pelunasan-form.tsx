"use client";

import { useState } from "react";
import { ActionForm } from "@/components/action-form";
import { pelunasanPinjaman } from "@/features/pinjaman/actions";
import { formatRupiah } from "@/lib/format";

export function PelunasanForm({ loanId, sisaPokok, jasaBulanan, bulanTerbayar, tenor, dasar, satuan, nilaiDefault, today }: {
  loanId: string; sisaPokok: number; jasaBulanan: number; bulanTerbayar: number; tenor: number;
  dasar: string; satuan: string; nilaiDefault: number; today: string;
}) {
  const pct = (bulanTerbayar / tenor) * 100;
  const [nilai, setNilai] = useState(String(nilaiDefault));
  const [manual, setManual] = useState("");
  const hitung = (n: number) => (dasar === "persen_sisa_pokok" ? Math.round((sisaPokok * n) / 100) : Math.round(n * jasaBulanan));
  const pinalti = manual !== "" ? Math.max(0, Number(manual) || 0) : hitung(Number(nilai) || 0);
  const rumus = dasar === "persen_sisa_pokok" ? "persen dari sisa pokok" : "kali jasa bulanan";

  return (
    <ActionForm action={pelunasanPinjaman} submitLabel="Catat pelunasan" variant="danger"
      confirmText={`Lunasi pinjaman sekarang? Total dibayar ${formatRupiah(sisaPokok + pinalti)}.`}>
      <input type="hidden" name="loan_id" value={loanId} />
      <p className="mb-3 text-sm text-muted">Angsuran terbayar {bulanTerbayar} dari {tenor} bulan ({pct.toFixed(0)}%). Aturan di Pengaturan: pinalti = {rumus}; nilai bawaan untuk pinjaman ini {nilaiDefault}{satuan}.</p>
      <div className="grid max-w-2xl gap-4 sm:grid-cols-3">
        <div><label className="label" htmlFor="pt">Tanggal pelunasan</label><input id="pt" name="tanggal" type="date" defaultValue={today} required className="input" /></div>
        <div><label className="label" htmlFor="pk">Pinalti ({satuan})</label><input id="pk" name="nilai" type="number" step="0.01" min={0} value={nilai} onChange={(e) => setNilai(e.target.value)} disabled={manual !== ""} className="input" /></div>
        <div><label className="label" htmlFor="pn">Atau nominal manual (Rp)</label><input id="pn" name="pinalti_nominal" type="number" inputMode="numeric" min={0} value={manual} onChange={(e) => setManual(e.target.value)} placeholder={`kosong = pakai ${satuan}`} className="input" /></div>
      </div>
      <dl className="mt-4 grid max-w-md grid-cols-[1fr_auto] gap-y-1 text-sm">
        <dt>Sisa pokok</dt><dd className="text-right tabular-nums">{formatRupiah(sisaPokok)}</dd>
        <dt>Pinalti jasa pelunasan</dt><dd className="text-right tabular-nums">{formatRupiah(pinalti)}</dd>
        <dt className="border-t-[3px] border-double border-ink pt-1 font-medium">Total dibayar</dt><dd className="border-t-[3px] border-double border-ink pt-1 text-right font-medium tabular-nums">{formatRupiah(sisaPokok + pinalti)}</dd>
      </dl>
      <p className="mt-2 text-sm text-muted">Ingin sekaligus mengambil pinjaman baru? Gunakan <a href={`/pinjaman/perbarui`} className="underline underline-offset-4">Perbarui pinjaman</a>. Angsuran bulan berjalan dicatat terpisah.</p>
    </ActionForm>
  );
}
