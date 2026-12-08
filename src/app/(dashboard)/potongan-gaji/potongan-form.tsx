"use client";

import { useEffect, useState } from "react";
import { ActionForm } from "@/components/action-form";
import { MoneyInput } from "@/components/money-input";
import { StrukPotonganModal, type StrukPotonganItem } from "@/components/struk/struk-potongan-modal";
import { catatPotonganGaji } from "@/features/potongan/actions";
import { formatRupiah } from "@/lib/format";

export type PotRow = {
  member_id: string; nip: string; nama: string; wajib: number; wajib_tarif: number; wajib_status: string;
  angsuran_pokok: number; angsuran_jasa: number; jumlah_pinjaman: number; angsuran_status: string;
};

const WAJIB_LABEL: Record<string, string> = { sudah: "sudah tercatat", belum_bergabung: "belum bergabung", tagih: "—" };
const ANGSURAN_LABEL: Record<string, string> = { sudah: "sudah tercatat", belum_mulai: "belum mulai diangsur", tidak_ada: "tidak ada pinjaman", tagih: "—" };

export function PotonganForm({ rows, tahun, bulan, tanggal, libur, editable }: { rows: PotRow[]; tahun: number; bulan: number; tanggal: string; libur: boolean; editable: boolean }) {
  const sum = (r: PotRow) => Number(r.wajib) + Number(r.angsuran_pokok) + Number(r.angsuran_jasa);
  const due = rows.filter((r) => sum(r) > 0);
  const key = due.map((r) => r.member_id).join(",");
  const [sel, setSel] = useState<Set<string>>(() => new Set(due.map((r) => r.member_id)));
  const [diterima, setDiterima] = useState("");
  const [printedItems, setPrintedItems] = useState<StrukPotonganItem[]>([]);
  const [printedTanggal, setPrintedTanggal] = useState(tanggal);
  const [modalOpen, setModalOpen] = useState(false);

  useEffect(() => { setSel(new Set(due.map((r) => r.member_id))); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [key]);

  const chosen = due.filter((r) => sel.has(r.member_id));
  const tWajib = chosen.reduce((a, r) => a + Number(r.wajib), 0);
  const tPokok = chosen.reduce((a, r) => a + Number(r.angsuran_pokok), 0);
  const tJasa = chosen.reduce((a, r) => a + Number(r.angsuran_jasa), 0);
  const total = tWajib + tPokok + tJasa;
  const selisih = diterima === "" ? null : Number(diterima) - total;
  const toggle = (id: string) => setSel((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const all = sel.size === due.length && due.length > 0;
  const nSudahWajib = rows.filter((r) => r.wajib_status === "sudah").length;
  const nBelumGabung = rows.filter((r) => r.wajib_status === "belum_bergabung").length;

  const captureChosen = (form: HTMLFormElement) => {
    const tglInput = form.querySelector<HTMLInputElement>('input[name="tanggal"]');
    setPrintedTanggal(tglInput?.value || tanggal);
    setPrintedItems(
      chosen.map((r) => ({
        member_id: r.member_id,
        nip: r.nip,
        nama: r.nama,
        wajib: Number(r.wajib),
        angsuran_pokok: Number(r.angsuran_pokok),
        angsuran_jasa: Number(r.angsuran_jasa),
        jumlah_pinjaman: Number(r.jumlah_pinjaman),
      }))
    );
  };

  return (
    <>
      <div
        onSubmitCapture={(e) => {
          const form = e.currentTarget.querySelector("form");
          if (form) captureChosen(form);
        }}
      >
        <ActionForm
          action={catatPotonganGaji}
          submitLabel={`Catat potongan gaji (${formatRupiah(total)})`}
          disabled={!editable || libur || sel.size === 0}
          onSuccess={() => {
            setDiterima("");
            setModalOpen(true);
          }}
          confirmText={`Catat potongan gaji ${formatRupiah(total)} untuk ${sel.size} anggota?`}
        >
          <input type="hidden" name="tahun" value={tahun} />
          <input type="hidden" name="bulan" value={bulan} />
          <div className="mb-4 grid max-w-2xl gap-4 sm:grid-cols-2">
            <div><label className="label" htmlFor="pg-t">Tanggal diterima</label><input id="pg-t" name="tanggal" type="date" defaultValue={tanggal} required className="input" /></div>
            <div><label className="label" htmlFor="pg-d">Jumlah diterima dari bagian gaji (Rp)</label><MoneyInput id="pg-d" name="diterima" value={diterima} onValueChange={setDiterima} placeholder="untuk pencocokan" /></div>
          </div>
          {(nSudahWajib > 0 || nBelumGabung > 0) && (
            <p className="mb-3 text-sm text-muted">
              {nSudahWajib > 0 && `${nSudahWajib} anggota simpanan wajibnya sudah tercatat bulan ini. `}
              {nBelumGabung > 0 && `${nBelumGabung} anggota belum bergabung pada bulan ini (cek tanggal bergabung di menu Anggota).`}
            </p>
          )}

          <div className="overflow-x-auto">
            <table className="w-full max-w-4xl text-left text-sm">
              <thead className="border-b-2 border-ink"><tr>
                <th className="w-10 py-2"><input type="checkbox" checked={all} disabled={!editable || libur || due.length === 0} onChange={() => setSel(all ? new Set() : new Set(due.map((r) => r.member_id)))} aria-label="Pilih semua" /></th>
                <th className="py-2 pr-4 font-medium">Anggota</th><th className="py-2 pr-4 text-right font-medium">Simpanan wajib</th>
                <th className="py-2 pr-4 text-right font-medium">Angsuran pokok</th><th className="py-2 pr-4 text-right font-medium">Jasa</th><th className="py-2 text-right font-medium">Jumlah</th>
              </tr></thead>
              <tbody>
                {rows.map((r) => {
                  const t = sum(r), has = t > 0;
                  return (
                    <tr key={r.member_id} className={`border-b border-line ${has ? "" : "text-muted"}`}>
                      <td className="py-1.5">{has && <input type="checkbox" name="member_ids" value={r.member_id} checked={sel.has(r.member_id)} disabled={!editable || libur} onChange={() => toggle(r.member_id)} aria-label={`Potongan ${r.nama}`} />}</td>
                      <td className="py-1.5 pr-4">{r.nama}</td>
                      <td className="py-1.5 pr-4 text-right tabular-nums">{Number(r.wajib) > 0 ? formatRupiah(r.wajib) : <span className="text-xs">{WAJIB_LABEL[r.wajib_status]}</span>}</td>
                      <td className="py-1.5 pr-4 text-right tabular-nums">{Number(r.angsuran_pokok) > 0 ? formatRupiah(r.angsuran_pokok) : <span className="text-xs">{ANGSURAN_LABEL[r.angsuran_status]}</span>}</td>
                      <td className="py-1.5 pr-4 text-right tabular-nums">{Number(r.angsuran_jasa) > 0 ? formatRupiah(r.angsuran_jasa) : ""}</td>
                      <td className="py-1.5 text-right tabular-nums">{has ? formatRupiah(t) : ""}</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot><tr className="border-t-[3px] border-double border-ink font-medium">
                <td /><td className="pt-2">{sel.size} anggota dipilih</td>
                <td className="pt-2 pr-4 text-right tabular-nums">{formatRupiah(tWajib)}</td>
                <td className="pt-2 pr-4 text-right tabular-nums">{formatRupiah(tPokok)}</td>
                <td className="pt-2 pr-4 text-right tabular-nums">{formatRupiah(tJasa)}</td>
                <td className="pt-2 text-right tabular-nums">{formatRupiah(total)}</td>
              </tr></tfoot>
            </table>
          </div>

          <div className="mt-4 max-w-2xl" aria-live="polite">
            {selisih !== null && (selisih === 0
              ? <p className="border-l-4 border-ok px-3 py-1.5 text-sm text-ok">Cocok: jumlah diterima sama dengan perhitungan.</p>
              : <><p className="border-l-4 border-danger px-3 py-1.5 text-sm text-danger">Selisih {formatRupiah(selisih)} ({selisih > 0 ? "diterima lebih besar" : "diterima lebih kecil"} dari hitungan). Jelaskan di catatan, atau hapus anggota yang tidak dipotong.</p>
                  <div className="mt-3"><label className="label" htmlFor="pg-c">Catatan penjelasan selisih</label><input id="pg-c" name="catatan" required className="input" /></div></>)}
          </div>
        </ActionForm>
      </div>

      {printedItems.length > 0 && (
        <div className="mt-4 flex items-center justify-between gap-3 border border-line bg-surface p-3 text-sm">
          <span>Struk potongan gaji untuk {printedItems.length} anggota siap dicetak (3 struk / lembar A4 landscape).</span>
          <button type="button" onClick={() => setModalOpen(true)} className="btn-primary text-xs">
            Cetak struk ({printedItems.length})
          </button>
        </div>
      )}

      <StrukPotonganModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        items={printedItems}
        tahun={tahun}
        bulan={bulan}
        tanggal={printedTanggal}
      />
    </>
  );
}