"use client";

import { useEffect, useState } from "react";
import { ActionForm } from "@/components/action-form";
import { catatAngsuranBulanan } from "@/features/pinjaman/actions";
import { formatRupiah } from "@/lib/format";

export type AngsuranRow = { id: string; nama: string; sisaBulan: number; pokok: number; jasa: number; paid: boolean };

export function AngsuranBatch({ rows, tahun, bulan, tanggal, libur, editable }: {
  rows: AngsuranRow[]; tahun: number; bulan: number; tanggal: string; libur: boolean; editable: boolean;
}) {
  const unpaid = rows.filter((r) => !r.paid);
  const key = unpaid.map((r) => r.id).join(",");
  const [sel, setSel] = useState<Set<string>>(() => new Set(unpaid.map((r) => r.id)));
  useEffect(() => { setSel(new Set(unpaid.map((r) => r.id))); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [key]);
  const toggle = (id: string) => setSel((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const all = sel.size === unpaid.length && unpaid.length > 0;
  const total = rows.filter((r) => sel.has(r.id)).reduce((a, r) => a + r.pokok + r.jasa, 0);

  return (
    <ActionForm action={catatAngsuranBulanan} submitLabel={`Catat ${sel.size} angsuran (${formatRupiah(total)})`} disabled={!editable || libur || sel.size === 0}>
      <input type="hidden" name="tahun" value={tahun} />
      <input type="hidden" name="bulan" value={bulan} />
      <div className="mb-3 max-w-xs"><label className="label" htmlFor="at">Tanggal angsuran</label><input id="at" name="tanggal" type="date" defaultValue={tanggal} required className="input" /></div>
      <div className="overflow-x-auto">
        <table className="w-full max-w-3xl text-left text-sm">
          <thead className="border-b-2 border-ink"><tr>
            <th className="w-10 py-2"><input type="checkbox" checked={all} disabled={!editable || libur || unpaid.length === 0} onChange={() => setSel(all ? new Set() : new Set(unpaid.map((r) => r.id)))} aria-label="Pilih semua" /></th>
            <th className="py-2 pr-4 font-medium">Anggota</th><th className="py-2 pr-4 text-right font-medium">Sisa bln</th>
            <th className="py-2 pr-4 text-right font-medium">Pokok</th><th className="py-2 pr-4 text-right font-medium">Jasa</th><th className="py-2 text-right font-medium">Status</th>
          </tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-b border-line">
                <td className="py-1.5">{!r.paid && <input type="checkbox" name="loan_ids" value={r.id} checked={sel.has(r.id)} disabled={!editable || libur} onChange={() => toggle(r.id)} aria-label={`Angsuran ${r.nama}`} />}</td>
                <td className="py-1.5 pr-4">{r.nama}</td>
                <td className="py-1.5 pr-4 text-right tabular-nums">{r.sisaBulan}{r.sisaBulan === 1 && <span className="ml-1 text-amber">terakhir</span>}</td>
                <td className="py-1.5 pr-4 text-right tabular-nums">{formatRupiah(r.pokok)}</td>
                <td className="py-1.5 pr-4 text-right tabular-nums">{formatRupiah(r.jasa)}</td>
                <td className="py-1.5 text-right">{r.paid ? <span className="text-ok">sudah</span> : <span className="text-muted">belum</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </ActionForm>
  );
}
