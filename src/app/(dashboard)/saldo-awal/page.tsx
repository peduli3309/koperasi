import { requireProfile } from "@/lib/auth/session";
import { MoneyInput } from "@/components/money-input";
import { createClient } from "@/lib/supabase/server";
import { formatRupiah, formatTanggal } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { ActionForm } from "@/components/action-form";
import {
  addMigratedBon, addMigratedLoan, deleteMigratedBon, deleteMigratedLoan,
  lockInitialSetup, saveInitialSetup, saveOpeningCapital, unlockInitialSetup,
} from "@/features/saldo-awal/actions";

type Member = { id: string; nip: string; nama: string };
type Setup = { tahun_mulai: number; kas_tunai_awal: number; dana_sosial_awal: number; hutang_shu_awal: number; hutang_pengurus_awal: number; selisih_awal: number; selisih_awal_catatan: string | null; is_locked: boolean; locked_at: string | null };
type LoanRow = { id: string; nama: string; nip: string; sisa_bulan: number; angsuran_pokok: number; jasa_bulanan: number; sisa_pokok: number };
type BonRow = { id: string; nama: string; nominal: number; tanggal_pinjam: string; tanggal_jatuh_tempo: string; biaya_jasa: number };

const Step = ({ n, title, children }: { n: number; title: string; children: React.ReactNode }) => (
  <section className="mb-10">
    <h2 className="font-display mb-3 flex items-baseline gap-3 border-b border-line pb-2 text-lg font-semibold">
      <span className="text-amber">{n}</span>{title}
    </h2>
    {children}
  </section>
);

export default async function SaldoAwalPage() {
  const me = await requireProfile(["bendahara", "super_admin"]);
  const writer = me.role === "bendahara" || me.role === "super_admin";
  const isSA = me.role === "super_admin";
  const supabase = await createClient();

  const [setupRes, membersRes, settingsRes] = await Promise.all([
    supabase.from("initial_setup").select("tahun_mulai,kas_tunai_awal,dana_sosial_awal,hutang_shu_awal,hutang_pengurus_awal,selisih_awal,selisih_awal_catatan,is_locked,locked_at").maybeSingle(),
    supabase.from("members").select("id,nip,nama").eq("status", "aktif").order("nama"),
    supabase.from("app_settings").select("biaya_jasa_bon").maybeSingle(),
  ]);
  const setup = (setupRes.data ?? null) as Setup | null;
  const members = (membersRes.data ?? []) as Member[];
  const jasaBonDefault = Number(settingsRes.data?.biaya_jasa_bon ?? 0);
  const locked = !!setup?.is_locked;
  const editable = writer && !locked;
  const tahun = setup?.tahun_mulai ?? new Date().getFullYear();

  const [capRes, loanRes, bonRes] = await Promise.all([
    supabase.from("member_opening_capital").select("member_id,modal_awal").eq("tahun", setup?.tahun_mulai ?? -1).eq("sumber", "migrasi"),
    supabase.from("v_loans").select("id,nip,nama,sisa_bulan,angsuran_pokok,jasa_bulanan,sisa_pokok").eq("sumber", "migrasi").order("nama"),
    supabase.from("v_bons").select("id,nama,nominal,tanggal_pinjam,tanggal_jatuh_tempo,biaya_jasa").eq("is_migrasi", true).order("nama"),
  ]);
  const capByMember = new Map<string, number>(((capRes.data ?? []) as { member_id: string; modal_awal: number }[]).map((c) => [c.member_id, Number(c.modal_awal)]));
  const loans = (loanRes.data ?? []) as LoanRow[];
  const bons = (bonRes.data ?? []) as BonRow[];

  const kas = Number(setup?.kas_tunai_awal ?? 0), sosial = Number(setup?.dana_sosial_awal ?? 0);
  const hShu = Number(setup?.hutang_shu_awal ?? 0), hPeng = Number(setup?.hutang_pengurus_awal ?? 0), selAwal = Number(setup?.selisih_awal ?? 0);
  const sumModal = [...capByMember.values()].reduce((a, b) => a + b, 0);
  const sumLoans = loans.reduce((a, l) => a + Number(l.sisa_pokok), 0);
  const sumBons = bons.reduce((a, b) => a + Number(b.nominal), 0);
  const aktiva = kas + sumBons + sumLoans, pasiva = sumModal + sosial + hShu + hPeng + selAwal, selisih = aktiva - pasiva;

  const memberOptions = (
    <select name="member_id" required defaultValue="" className="input" aria-label="Anggota">
      <option value="" disabled>Pilih anggota</option>
      {members.map((m) => <option key={m.id} value={m.id}>{m.nama} ({m.nip})</option>)}
    </select>
  );

  return (
    <>
      <PageHeader title="Saldo awal" description="Migrasi data dari pembukuan lama. Isi, periksa neraca, lalu kunci. Bendahara dan Super Admin dapat mengisi; hanya Super Admin yang dapat membuka kunci." />

      {locked ? (
        <p className="mb-8 border-l-2 border-ok bg-white px-4 py-3 text-sm">Data awal terkunci{setup?.locked_at && ` sejak ${formatTanggal(setup.locked_at)}`} dan tidak dapat diubah.</p>
      ) : !writer ? (
        <p className="mb-8 border-l-2 border-amber bg-white px-4 py-3 text-sm">Hanya Bendahara dan Super Admin yang dapat mengisi saldo awal. Anda melihat data dalam mode baca.</p>
      ) : members.length === 0 ? (
        <p className="mb-8 border-l-2 border-amber bg-white px-4 py-3 text-sm">Belum ada anggota aktif. Tambahkan anggota di menu Anggota sebelum mengisi saldo awal.</p>
      ) : null}

      <Step n={1} title="Tahun mulai, kas, dana sosial, dan hutang SHU">
        {editable ? (
          <ActionForm action={saveInitialSetup} submitLabel="Simpan">
            <div className="grid max-w-3xl gap-4 sm:grid-cols-3">
              <div><label className="label" htmlFor="tm">Tahun buku pertama di aplikasi</label><input id="tm" name="tahun_mulai" type="number" defaultValue={tahun} required className="input" /></div>
              <div><label className="label" htmlFor="kas">Kas + bank awal (Rp)</label><MoneyInput id="kas" name="kas_tunai_awal" defaultValue={kas} required /></div>
              <div><label className="label" htmlFor="ds">Saldo dana sosial (Rp)</label><MoneyInput id="ds" name="dana_sosial_awal" defaultValue={sosial} required /></div>
              <div><label className="label" htmlFor="hs">SHU anggota belum dibayar (Rp)</label><MoneyInput id="hs" name="hutang_shu_awal" defaultValue={hShu} /></div>
              <div><label className="label" htmlFor="hp">Honor/dana pengurus belum dibayar (Rp)</label><MoneyInput id="hp" name="hutang_pengurus_awal" defaultValue={hPeng} /></div>
              <div><label className="label" htmlFor="sa">Selisih saldo awal (Rp, boleh minus)</label><input id="sa" name="selisih_awal" type="number" defaultValue={selAwal} className="input" /></div>
              <div className="sm:col-span-3"><label className="label" htmlFor="sc">Penjelasan selisih (wajib bila selisih tidak nol)</label><input id="sc" name="selisih_awal_catatan" defaultValue={setup?.selisih_awal_catatan ?? ""} className="input" /></div>
            </div>
            <p className="mt-2 text-sm text-muted">Semua angka di langkah 2–4 adalah posisi per 31 Desember {tahun - 1}. Kas = hitungan kas tunai + saldo bank sebenarnya (sudah termasuk dana sosial dan SHU yang belum dibayar). SHU/honor tahun lalu yang baru dibayar setelah RAT dicatat sebagai hutang, bukan modal. Bila neraca masih berselisih setelah semua data diperiksa, catat sebagai <b>selisih saldo awal</b> beserta penjelasannya agar terlihat, bukan disembunyikan.</p>
          </ActionForm>
        ) : setup ? (
          <dl className="grid max-w-md grid-cols-[14rem_1fr] gap-y-1 text-sm">
            <dt className="text-muted">Tahun buku pertama</dt><dd>{setup.tahun_mulai}</dd>
            <dt className="text-muted">Kas awal</dt><dd>{formatRupiah(kas)}</dd>
            <dt className="text-muted">Dana sosial</dt><dd>{formatRupiah(sosial)}</dd>
            <dt className="text-muted">SHU anggota belum dibayar</dt><dd>{formatRupiah(hShu)}</dd>
            <dt className="text-muted">Dana pengurus belum dibayar</dt><dd>{formatRupiah(hPeng)}</dd>
            <dt className="text-muted">Selisih saldo awal</dt><dd>{formatRupiah(selAwal)}{setup.selisih_awal_catatan && ` — ${setup.selisih_awal_catatan}`}</dd>
          </dl>
        ) : <p className="text-sm text-muted">Belum diisi.</p>}
      </Step>

      <Step n={2} title={`Modal awal per anggota (per 31 Des ${tahun - 1})`}>
        {!setup ? <p className="text-sm text-muted">Simpan langkah 1 terlebih dahulu.</p> : (
          <ActionForm action={saveOpeningCapital} submitLabel="Simpan modal awal" disabled={!editable}>
            <div className="overflow-x-auto">
              <table className="w-full max-w-2xl text-left text-sm">
                <thead className="border-b-2 border-ink"><tr><th className="py-2 pr-4 font-medium">Anggota</th><th className="py-2 text-right font-medium">Modal awal (Rp)</th></tr></thead>
                <tbody>
                  {members.map((m) => (
                    <tr key={m.id} className="border-b border-line">
                      <td className="py-1.5 pr-4">{m.nama}<span className="ml-2 text-muted">{m.nip}</span></td>
                      <td className="py-1.5 text-right">
                        {editable
                          ? <MoneyInput name={`modal_${m.id}`} defaultValue={capByMember.get(m.id) ?? ""} className="input w-44 text-right tabular-nums" aria-label={`Modal awal ${m.nama}`} />
                          : <span className="tabular-nums">{formatRupiah(capByMember.get(m.id) ?? 0)}</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot><tr><td className="pt-2 font-medium">Total tersimpan</td><td className="pt-2 text-right font-medium tabular-nums">{formatRupiah(sumModal)}</td></tr></tfoot>
              </table>
            </div>
          </ActionForm>
        )}
      </Step>

      <Step n={3} title="Pinjaman yang masih berjalan">
        {loans.length > 0 && (
          <div className="mb-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b-2 border-ink"><tr>
                <th className="py-2 pr-4 font-medium">Anggota</th><th className="py-2 pr-4 text-right font-medium">Sisa bulan</th>
                <th className="py-2 pr-4 text-right font-medium">Angsuran pokok</th><th className="py-2 pr-4 text-right font-medium">Jasa/bulan</th>
                <th className="py-2 pr-4 text-right font-medium">Piutang</th><th className="py-2" />
              </tr></thead>
              <tbody>
                {loans.map((l) => (
                  <tr key={l.id} className="border-b border-line">
                    <td className="py-2 pr-4">{l.nama}</td>
                    <td className="py-2 pr-4 text-right tabular-nums">{l.sisa_bulan}</td>
                    <td className="py-2 pr-4 text-right tabular-nums">{formatRupiah(l.angsuran_pokok)}</td>
                    <td className="py-2 pr-4 text-right tabular-nums">{formatRupiah(l.jasa_bulanan)}</td>
                    <td className="py-2 pr-4 text-right tabular-nums">{formatRupiah(l.sisa_pokok)}</td>
                    <td className="py-2 text-right">{editable && <ActionForm action={deleteMigratedLoan} submitLabel="Hapus" variant="danger" confirmText={`Hapus pinjaman ${l.nama}?`}><input type="hidden" name="id" value={l.id} /></ActionForm>}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot><tr><td colSpan={4} className="pt-2 font-medium">Total piutang pinjaman</td><td className="pt-2 text-right font-medium tabular-nums">{formatRupiah(sumLoans)}</td><td /></tr></tfoot>
            </table>
          </div>
        )}
        {loans.length === 0 && !editable && <p className="text-sm text-muted">Tidak ada pinjaman berjalan.</p>}
        {editable && setup && (
          <ActionForm action={addMigratedLoan} submitLabel="Tambah pinjaman" resetOnSuccess className="border border-line bg-white p-4">
            <div className="grid gap-4 sm:grid-cols-4">
              <div className="sm:col-span-2"><label className="label">Anggota</label>{memberOptions}</div>
              <div><label className="label" htmlFor="sb">Sisa bulan</label><input id="sb" name="sisa_bulan" type="number" min={1} max={120} required className="input" /></div>
              <div><label className="label" htmlFor="ap">Angsuran pokok/bulan</label><MoneyInput id="ap" name="angsuran_pokok" required className="input" /></div>
              <div><label className="label" htmlFor="jb">Jasa/bulan</label><MoneyInput id="jb" name="jasa_bulanan" required className="input" /></div>
            </div>
            <p className="mt-2 text-sm text-muted">Piutang = sisa bulan × angsuran pokok. Jasa dibekukan di nominal ini dan tidak terpengaruh skema jasa baru.</p>
          </ActionForm>
        )}
      </Step>

      <Step n={4} title="Bon yang masih aktif">
        {bons.length > 0 && (
          <div className="mb-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b-2 border-ink"><tr>
                <th className="py-2 pr-4 font-medium">Anggota</th><th className="py-2 pr-4 text-right font-medium">Nominal</th>
                <th className="py-2 pr-4 font-medium">Tgl pinjam</th><th className="py-2 pr-4 font-medium">Jatuh tempo</th><th className="py-2" />
              </tr></thead>
              <tbody>
                {bons.map((b) => (
                  <tr key={b.id} className="border-b border-line">
                    <td className="py-2 pr-4">{b.nama}</td>
                    <td className="py-2 pr-4 text-right tabular-nums">{formatRupiah(b.nominal)}</td>
                    <td className="py-2 pr-4">{formatTanggal(b.tanggal_pinjam)}</td>
                    <td className="py-2 pr-4">{formatTanggal(b.tanggal_jatuh_tempo)}</td>
                    <td className="py-2 text-right">{editable && <ActionForm action={deleteMigratedBon} submitLabel="Hapus" variant="danger" confirmText={`Hapus bon ${b.nama}?`}><input type="hidden" name="id" value={b.id} /></ActionForm>}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot><tr><td className="pt-2 font-medium">Total piutang bon</td><td className="pt-2 text-right font-medium tabular-nums">{formatRupiah(sumBons)}</td><td colSpan={3} /></tr></tfoot>
            </table>
          </div>
        )}
        {bons.length === 0 && !editable && <p className="text-sm text-muted">Tidak ada bon aktif.</p>}
        {editable && setup && (
          <ActionForm action={addMigratedBon} submitLabel="Tambah bon" resetOnSuccess className="border border-line bg-white p-4">
            <div className="grid gap-4 sm:grid-cols-5">
              <div className="sm:col-span-2"><label className="label">Anggota</label>{memberOptions}</div>
              <div><label className="label" htmlFor="bn">Nominal</label><MoneyInput id="bn" name="nominal" required className="input" /></div>
              <div><label className="label" htmlFor="bp">Tgl pinjam</label><input id="bp" name="tanggal_pinjam" type="date" required className="input" /></div>
              <div><label className="label" htmlFor="bt">Jatuh tempo</label><input id="bt" name="tanggal_jatuh_tempo" type="date" required className="input" /></div>
              <input type="hidden" name="biaya_jasa" value={jasaBonDefault} />
            </div>
          </ActionForm>
        )}
      </Step>

      <Step n={5} title="Periksa neraca awal dan kunci">
        <div className="grid max-w-3xl gap-8 sm:grid-cols-2">
          <table className="text-sm"><caption className="mb-1 text-left font-medium">Aktiva</caption><tbody>
            <tr><td className="py-1 pr-6">Kas</td><td className="text-right tabular-nums">{formatRupiah(kas)}</td></tr>
            <tr><td className="py-1 pr-6">Piutang bon</td><td className="text-right tabular-nums">{formatRupiah(sumBons)}</td></tr>
            <tr><td className="py-1 pr-6">Piutang pinjaman</td><td className="text-right tabular-nums">{formatRupiah(sumLoans)}</td></tr>
            <tr className="border-t-[3px] border-double border-ink font-medium"><td className="py-1 pr-6">Total</td><td className="text-right tabular-nums">{formatRupiah(aktiva)}</td></tr>
          </tbody></table>
          <table className="text-sm"><caption className="mb-1 text-left font-medium">Pasiva</caption><tbody>
            <tr><td className="py-1 pr-6">Modal anggota</td><td className="text-right tabular-nums">{formatRupiah(sumModal)}</td></tr>
            <tr><td className="py-1 pr-6">Dana sosial</td><td className="text-right tabular-nums">{formatRupiah(sosial)}</td></tr>
            <tr><td className="py-1 pr-6">Hutang SHU anggota</td><td className="text-right tabular-nums">{formatRupiah(hShu)}</td></tr>
            <tr><td className="py-1 pr-6">Hutang dana pengurus</td><td className="text-right tabular-nums">{formatRupiah(hPeng)}</td></tr>
            <tr><td className="py-1 pr-6">Selisih saldo awal</td><td className="text-right tabular-nums">{formatRupiah(selAwal)}</td></tr>
            <tr className="border-t-[3px] border-double border-ink font-medium"><td className="py-1 pr-6">Total</td><td className="text-right tabular-nums">{formatRupiah(pasiva)}</td></tr>
          </tbody></table>
        </div>
        <p className={`mt-4 text-sm ${selisih === 0 && setup ? "text-ok" : "text-danger"}`} role="status">
          {!setup ? "Isi langkah 1–4 terlebih dahulu." : selisih === 0 ? "Neraca seimbang." : `Belum seimbang: Aktiva ${selisih > 0 ? "lebih besar" : "lebih kecil"} ${formatRupiah(Math.abs(selisih))} dari Pasiva. Periksa kas, modal, piutang, dana sosial, atau hutang SHU.`}
        </p>
        {editable && setup && (
          <div className="mt-4 max-w-xl">
            <ActionForm
              action={lockInitialSetup}
              submitLabel="Kunci data awal"
              disabled={selisih !== 0}
              confirmText="Kunci data awal? Setelah dikunci, perubahan hanya bisa dilakukan Super Admin dengan alasan tertulis. Pastikan semua angka sudah benar."
            >
              <p className="text-sm text-muted">Mengunci data awal, membuka tahun buku {setup.tahun_mulai}, mencatat saldo awal dana sosial dan hutang SHU. Hanya Super Admin yang dapat membukanya kembali.</p>
            </ActionForm>
          </div>
        )}
        {locked && isSA && (
          <div className="mt-6 max-w-xl border border-line bg-white p-4">
            <p className="mb-2 font-medium">Buka kunci data awal (Super Admin)</p>
            <ActionForm action={unlockInitialSetup} submitLabel="Buka kunci" variant="danger" confirmText="Buka kunci data awal untuk koreksi? Tindakan ini tercatat di audit log.">
              <label className="label" htmlFor="ua">Alasan (wajib, min. 10 karakter)</label>
              <input id="ua" name="alasan" required minLength={10} placeholder="mis. kas awal salah input, seharusnya sesuai rekening koran" className="input" />
              <p className="mt-2 text-sm text-muted">Setelah dibuka, angka dapat dikoreksi lalu dikunci kembali. Tidak dapat dibuka bila sudah ada tahun buku yang ditutup.</p>
            </ActionForm>
          </div>
        )}
      </Step>
    </>
  );
}
