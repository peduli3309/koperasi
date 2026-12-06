"use client";

import { useState } from "react";
import { ActionForm } from "@/components/action-form";
import { bayarShu } from "@/features/tutup-buku/actions";
import { formatRupiah } from "@/lib/format";

export type PayRow = { id: string; label: string; nominal: number };

export function BayarShuForm({ rows, today, editable }: { rows: PayRow[]; today: string; editable: boolean }) {
  const [sel, setSel] = useState<Set<string>>(() => new Set(rows.map((r) => r.id)));
  const total = rows.filter((r) => sel.has(r.id)).reduce((a, r) => a + Number(r.nominal), 0);
  const toggle = (id: string) => setSel((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  return (
    <ActionForm action={bayarShu} submitLabel={`Catat pembayaran (${formatRupiah(total)})`} disabled={!editable || sel.size === 0}
      confirmText={`Catat pembayaran ${formatRupiah(total)}? Kas berkurang pada tanggal yang dipilih.`}>
      <div className="mb-3 max-w-xs"><label className="label" htmlFor="bs-t">Tanggal dibayar</label><input id="bs-t" name="tanggal" type="date" defaultValue={today} required className="input" /></div>
      <table className="w-full max-w-2xl text-sm"><tbody>
        {rows.map((r) => (
          <tr key={r.id} className="border-b border-line">
            <td className="w-10 py-1.5"><input type="checkbox" name="ids" value={r.id} checked={sel.has(r.id)} disabled={!editable} onChange={() => toggle(r.id)} aria-label={r.label} /></td>
            <td className="py-1.5 pr-4">{r.label}</td>
            <td className="py-1.5 text-right tabular-nums">{formatRupiah(r.nominal)}</td>
          </tr>
        ))}
      </tbody></table>
    </ActionForm>
  );
}
