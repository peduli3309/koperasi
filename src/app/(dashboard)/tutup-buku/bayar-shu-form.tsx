"use client";

import { useState } from "react";
import { ActionForm } from "@/components/action-form";
import { bayarShu } from "@/features/tutup-buku/actions";
import { formatRupiah } from "@/lib/format";

export type Hutang = { id: string; label: string; tahun: number; nominal: number };

export function BayarShuForm({ rows, today }: { rows: Hutang[]; today: string }) {
  const [sel, setSel] = useState<Set<string>>(new Set());
  const total = rows.filter((r) => sel.has(r.id)).reduce((a, r) => a + Number(r.nominal), 0);
  const toggle = (id: string) => setSel((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const all = sel.size === rows.length && rows.length > 0;
  return (
    <ActionForm action={bayarShu} submitLabel={`Catat pembayaran (${formatRupiah(total)})`} disabled={sel.size === 0} onSuccess={() => setSel(new Set())}
      confirmText={`Catat pembayaran ${formatRupiah(total)}? Kas akan berkurang.`}>
      <div className="mb-3 max-w-xs"><label className="label" htmlFor="bs-t">Tanggal dibayar</label><input id="bs-t" name="tanggal" type="date" defaultValue={today} required className="input" /></div>
      <table className="w-full max-w-2xl text-left text-sm">
        <thead className="border-b-2 border-ink"><tr>
          <th className="w-10 py-2"><input type="checkbox" checked={all} onChange={() => setSel(all ? new Set() : new Set(rows.map((r) => r.id)))} aria-label="Pilih semua" /></th>
          <th className="py-2 pr-4 font-medium">Penerima</th><th className="py-2 pr-4 font-medium">SHU tahun</th><th className="py-2 text-right font-medium">Jumlah</th>
        </tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={r.id} className="border-b border-line">
            <td className="py-1.5"><input type="checkbox" name="ids" value={r.id} checked={sel.has(r.id)} onChange={() => toggle(r.id)} aria-label={`Bayar ${r.label}`} /></td>
            <td className="py-1.5 pr-4">{r.label}</td><td className="py-1.5 pr-4">{r.tahun}</td><td className="py-1.5 text-right tabular-nums">{formatRupiah(r.nominal)}</td>
          </tr>))}</tbody>
      </table>
    </ActionForm>
  );
}
