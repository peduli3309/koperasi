"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { MoneyInput } from "@/components/money-input";
import { quickEntry } from "@/features/quick/actions";
import { NAMA_BULAN } from "@/lib/format";

export type QuickData = {
  today: string;
  members: { id: string; nama: string; nip: string }[];
  bons: { id: string; member_id: string; sisa: number; jatuh_tempo: string; jasaDefault: number }[];
  loans: { id: string; member_id: string; angsuran: number; sisa_bulan: number }[];
  categories: { id: number; nama: string }[];
  wajibNominal: number;
  pokokNominal: number;
  bulanLibur: number | null;
};

const JENIS: { v: string; label: string; group: string }[] = [
  { v: "bon_baru", label: "Bon baru", group: "Bon" },
  { v: "bayar_bon", label: "Bayar bon (penuh / cicil)", group: "Bon" },
  { v: "simpanan_wajib", label: "Simpanan wajib", group: "Simpanan" },
  { v: "simpanan_pokok", label: "Simpanan pokok", group: "Simpanan" },
  { v: "simpanan_sukarela", label: "Simpanan sukarela", group: "Simpanan" },
  { v: "tambahan_modal", label: "Tambahan modal", group: "Simpanan" },
  { v: "pengambilan_modal", label: "Pengambilan modal", group: "Simpanan" },
  { v: "angsuran", label: "Angsuran pinjaman", group: "Pinjaman" },
  { v: "pinjaman_baru", label: "Pinjaman baru", group: "Pinjaman" },
  { v: "pengeluaran", label: "Pengeluaran operasional", group: "Kas" },
  { v: "pendapatan", label: "Pendapatan lain / bagi hasil bank", group: "Kas" },
  { v: "santunan", label: "Santunan dana sosial", group: "Kas" },
];
const GROUPS = ["Bon", "Simpanan", "Pinjaman", "Kas"];
const MEMBER_TYPES = ["bon_baru", "bayar_bon", "simpanan_wajib", "simpanan_pokok", "simpanan_sukarela", "tambahan_modal", "pengambilan_modal", "angsuran", "pinjaman_baru", "santunan"];

export function QuickEntry({ data }: { data: QuickData }) {
  const ref = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const [jenis, setJenis] = useState("");
  const [member, setMember] = useState("");
  const [bonId, setBonId] = useState("");
  const [nominal, setNominal] = useState("");
  const [jasa, setJasa] = useState("");

  const reset = () => { setMember(""); setBonId(""); setNominal(""); setJasa(""); };
  const pickJenis = (v: string) => {
    setJenis(v); setBonId(""); setJasa("");
    setNominal(v === "simpanan_wajib" ? String(data.wajibNominal) : v === "simpanan_pokok" ? String(data.pokokNominal) : "");
  };
  const memberBons = data.bons.filter((b) => b.member_id === member);
  const memberLoans = data.loans.filter((l) => l.member_id === member);
  const needsMember = MEMBER_TYPES.includes(jenis);
  const monthNow = Number(data.today.slice(5, 7));
  const bulanOpts = NAMA_BULAN.map((n, i) => ({ v: i + 1, n }));

  return (
    <>
      <button type="button" onClick={() => ref.current?.showModal()}
        className="btn-primary fixed bottom-20 right-4 z-30 rounded-full px-5 py-3 text-base shadow-lg md:bottom-6 md:right-6 print:hidden" aria-label="Catat transaksi cepat">+ Catat</button>

      <dialog ref={ref} className="m-0 mt-auto max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-lg border border-line bg-paper p-0 text-ink backdrop:bg-black/40 md:m-auto md:rounded-lg">
        <div className="flex items-center justify-between border-b-[3px] border-double border-ink px-5 py-3">
          <h2 className="font-display text-lg font-semibold">Catat cepat</h2>
          <button type="button" onClick={() => ref.current?.close()} className="btn-quiet px-3 py-1" aria-label="Tutup">Tutup</button>
        </div>
        <div className="p-5">
          <ActionForm action={quickEntry} submitLabel="Simpan" disabled={!jenis}
            onSuccess={() => { reset(); router.refresh(); }}>
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div><label className="label" htmlFor="qe-t">Tanggal</label><input id="qe-t" name="tanggal" type="date" defaultValue={data.today} required className="input" /></div>
                <div><label className="label" htmlFor="qe-j">Jenis transaksi</label>
                  <select id="qe-j" name="jenis" value={jenis} onChange={(e) => pickJenis(e.target.value)} required className="input">
                    <option value="" disabled>Pilih jenis</option>
                    {GROUPS.map((g) => <optgroup key={g} label={g}>{JENIS.filter((j) => j.group === g).map((j) => <option key={j.v} value={j.v}>{j.label}</option>)}</optgroup>)}
                  </select></div>
              </div>

              {needsMember && (
                <div><label className="label" htmlFor="qe-m">{jenis === "santunan" ? "Penerima (opsional)" : "Anggota"}</label>
                  <select id="qe-m" name="member_id" value={member} onChange={(e) => { setMember(e.target.value); setBonId(""); }} required={jenis !== "santunan"} className="input">
                    <option value="">{jenis === "santunan" ? "— umum / bukan anggota —" : "Pilih anggota"}</option>
                    {data.members.map((m) => <option key={m.id} value={m.id}>{m.nama} ({m.nip})</option>)}
                  </select></div>
              )}

              {jenis === "bayar_bon" && member && (
                memberBons.length === 0 ? <p className="text-sm text-muted">Anggota ini tidak punya bon aktif.</p> :
                <div><label className="label" htmlFor="qe-b">Bon</label>
                  <select id="qe-b" name="bon_id" value={bonId} required className="input"
                    onChange={(e) => { const b = memberBons.find((x) => x.id === e.target.value); setBonId(e.target.value); setNominal(b ? String(b.sisa) : ""); setJasa(b ? String(b.jasaDefault) : ""); }}>
                    <option value="" disabled>Pilih bon</option>
                    {memberBons.map((b) => <option key={b.id} value={b.id}>Sisa {Number(b.sisa).toLocaleString("id-ID")} · jatuh tempo {b.jatuh_tempo}</option>)}
                  </select></div>
              )}
              {jenis === "bayar_bon" && bonId && (
                <div><label className="label" htmlFor="qe-js">Jasa bon (Rp)</label><MoneyInput id="qe-js" name="jasa" value={jasa} onValueChange={setJasa} />
                  <p className="mt-1 text-xs text-muted">Terisi otomatis bila lewat jatuh tempo. Kurangi pokok di bawah untuk membayar sebagian.</p></div>
              )}

              {(jenis === "simpanan_wajib" || jenis === "angsuran") && (
                <div><label className="label" htmlFor="qe-bl">Untuk bulan</label>
                  <select id="qe-bl" name="bulan" defaultValue={monthNow} className="input">
                    {bulanOpts.map((b) => <option key={b.v} value={b.v}>{b.n}{data.bulanLibur === b.v ? " (libur)" : ""}</option>)}
                  </select></div>
              )}
              {jenis === "angsuran" && member && (
                memberLoans.length === 0 ? <p className="text-sm text-muted">Anggota ini tidak punya pinjaman berjalan.</p> :
                <div><label className="label" htmlFor="qe-l">Pinjaman</label>
                  <select id="qe-l" name="loan_id" required defaultValue="" className="input"><option value="" disabled>Pilih pinjaman</option>
                    {memberLoans.map((l) => <option key={l.id} value={l.id}>Angsuran {Number(l.angsuran).toLocaleString("id-ID")} · {l.sisa_bulan} bulan lagi</option>)}</select>
                  <p className="mt-1 text-xs text-muted">Pokok + jasa dihitung otomatis (angsuran terakhir = sisa pokok).</p></div>
              )}

              {jenis === "pinjaman_baru" && <div><label className="label" htmlFor="qe-tn">Tenor (bulan)</label><input id="qe-tn" name="tenor" type="number" inputMode="numeric" min={1} required className="input" /></div>}
              {jenis === "pengeluaran" && (
                <div><label className="label" htmlFor="qe-k">Kategori</label>
                  <select id="qe-k" name="category_id" required defaultValue="" className="input"><option value="" disabled>Pilih kategori</option>
                    {data.categories.map((c) => <option key={c.id} value={c.id}>{c.nama}</option>)}</select></div>
              )}
              {jenis === "pendapatan" && (
                <div><label className="label" htmlFor="qe-p">Jenis pendapatan</label>
                  <select id="qe-p" name="kategori" defaultValue="bagi_hasil_bank" className="input"><option value="bagi_hasil_bank">Bagi hasil rekening bank</option><option value="lainnya">Pendapatan lain</option></select></div>
              )}

              {jenis && jenis !== "angsuran" && (
                <div><label className="label" htmlFor="qe-n">{jenis === "simpanan_wajib" ? "Nominal (sesuai tarif)" : jenis === "bayar_bon" ? "Pokok dibayar (Rp)" : "Nominal (Rp)"}</label>
                  <MoneyInput id="qe-n" name="nominal" value={nominal} onValueChange={setNominal} required={jenis !== "simpanan_pokok"} /></div>
              )}
              {["pengeluaran", "pendapatan", "santunan", "simpanan_sukarela", "tambahan_modal", "pengambilan_modal"].includes(jenis) && (
                <div><label className="label" htmlFor="qe-ket">Keterangan (opsional)</label><input id="qe-ket" name="keterangan" className="input" /></div>
              )}
            </div>
          </ActionForm>
          <p className="mt-5 border-t border-line pt-3 text-sm text-muted">
            Untuk transaksi besar: <Link href="/potongan-gaji" onClick={() => ref.current?.close()} className="underline underline-offset-4">Potongan gaji</Link> ·{" "}
            <Link href="/pinjaman/pelunasan" onClick={() => ref.current?.close()} className="underline underline-offset-4">Pelunasan pinjaman</Link> ·{" "}
            <Link href="/pinjaman/perbarui" onClick={() => ref.current?.close()} className="underline underline-offset-4">Perbarui pinjaman</Link> ·{" "}
            <Link href="/operasional#bank" onClick={() => ref.current?.close()} className="underline underline-offset-4">Catatan bank</Link>
          </p>
        </div>
      </dialog>
    </>
  );
}
