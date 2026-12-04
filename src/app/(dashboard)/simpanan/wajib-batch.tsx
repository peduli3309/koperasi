"use client";

import { useEffect, useState } from "react";
import { ActionForm } from "@/components/action-form";
import { catatSetoranWajib } from "@/features/simpanan/actions";
import { formatRupiah } from "@/lib/format";

export type WajibRow = { id: string; nama: string; nip: string; paid: boolean };

export function WajibBatch({ rows, tahun, bulan, tanggal, nominal, libur, editable }: {
  rows: WajibRow[]; tahun: number; bulan: number; tanggal: string; nominal: number; libur: boolean; editable: boolean;
}) {
  const unpaidIds = rows.filter((r) => !r.paid).map((r) => r.id);
  const key = unpaidIds.join(",");
  const [sel, setSel] = useState<Set<string>>(() => new Set(unpaidIds));
  useEffect(() => { setSel(new Set(unpaidIds)); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [key]);

  const toggle = (id: string) => setSel((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const all = sel.size === unpaidIds.length && unpaidIds.length > 0;

  return (
    <ActionForm action={catatSetoranWajib} submitLabel={`Catat ${sel.size} setoran (${formatRupiah(sel.size * nominal)})`} disabled={!editable || libur || sel.size === 0}>
      <input type="hidden" name="tahun" value={tahun} />
      <input type="hidden" name="bulan" value={bulan} />
      <div className="mb-3 max-w-xs">
        <label className="label" htmlFor="wt">Tanggal setoran</label>
        <input id="wt" name="tanggal" type="date" defaultValue={tanggal} required className="input" />
      </div>
      <div className="overflow-x-auto">
        <table className="w-full max-w-2xl text-left text-sm">
          <thead className="border-b-2 border-ink"><tr>
            <th className="w-10 py-2"><input type="checkbox" checked={all} disabled={!editable || libur || unpaidIds.length === 0}
              onChange={() => setSel(all ? new Set() : new Set(unpaidIds))} aria-label="Pilih semua" /></th>
            <th className="py-2 pr-4 font-medium">Anggota</th><th className="py-2 text-right font-medium">Status</th>
          </tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-b border-line">
                <td className="py-1.5">{r.paid ? null : (
                  <input type="checkbox" name="member_ids" value={r.id} checked={sel.has(r.id)} disabled={!editable || libur}
                    onChange={() => toggle(r.id)} aria-label={`Setoran ${r.nama}`} />)}</td>
                <td className="py-1.5 pr-4">{r.nama}<span className="ml-2 text-muted">{r.nip}</span></td>
                <td className="py-1.5 text-right">{r.paid ? <span className="text-ok">sudah setor</span> : <span className="text-muted">belum</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </ActionForm>
  );
}
