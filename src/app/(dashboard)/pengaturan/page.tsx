import { requireProfile } from "@/lib/auth/session";
import { MoneyInput } from "@/components/money-input";
import { createClient } from "@/lib/supabase/server";
import { formatBulan, formatRupiah, NAMA_BULAN } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { ActionForm } from "@/components/action-form";
import {
  activateScheme, addWajibRate, deleteScheme, saveBon, saveKoperasi, savePengurus,
  savePinjaman, saveShu, saveSimpananPokok, setBulanLibur,
} from "@/features/pengaturan/actions";
import { SchemeForm } from "./scheme-form";

type Settings = Record<string, number>;
type Koperasi = { nama: string; badan_hukum: string | null; alamat: string | null; telepon: string | null; instansi: string | null; kota_ttd: string | null };
type Signer = { jabatan: string; nama: string; nip: string | null };
type Rate = { id: number; nominal: number; berlaku_mulai: string };
type Scheme = { id: number; nama: string; mode: string; persen_per_bulan: number | null; kelipatan_nominal: number | null; jasa_per_kelipatan: number | null; is_active: boolean };
type Range = { scheme_id: number; min_nominal: number; max_nominal: number | null; jasa_per_bulan: number };
type Fiscal = { tahun: number; bulan_libur: number | null };

const Section = ({ n, title, note, children }: { n: number; title: string; note?: string; children: React.ReactNode }) => (
  <section className="mb-10">
    <h2 className="font-display flex items-baseline gap-3 border-b border-line pb-2 text-lg font-semibold"><span className="text-amber">{n}</span>{title}</h2>
    {note && <p className="mt-2 mb-3 text-sm text-muted">{note}</p>}
    <div className={note ? "" : "mt-3"}>{children}</div>
  </section>
);
const Field = ({ label, name, defaultValue, type = "text", step, min, required, money }: { label: string; name: string; defaultValue?: string | number | null; type?: string; step?: string; min?: number; required?: boolean; money?: boolean }) => (
  <div><label className="label" htmlFor={name}>{label}</label>
    {money ? <MoneyInput id={name} name={name} defaultValue={defaultValue} required={required} />
      : <input id={name} name={name} type={type} step={step} min={min} required={required} defaultValue={defaultValue ?? ""} className="input" />}</div>
);

export default async function PengaturanPage() {
  const me = await requireProfile(["super_admin", "bendahara"]);
  const admin = me.role === "super_admin";
  const supabase = await createClient();

  const [kop, sig, set, rates, sch, rng, used, fy] = await Promise.all([
    supabase.from("koperasi_profile").select("nama,badan_hukum,alamat,telepon,instansi,kota_ttd").maybeSingle(),
    supabase.from("pengurus_signatories").select("jabatan,nama,nip").eq("is_current", true),
    supabase.from("app_settings").select("*").maybeSingle(),
    supabase.from("simpanan_wajib_rates").select("id,nominal,berlaku_mulai").order("berlaku_mulai", { ascending: false }),
    supabase.from("jasa_schemes").select("id,nama,mode,persen_per_bulan,kelipatan_nominal,jasa_per_kelipatan,is_active").order("id", { ascending: false }),
    supabase.from("jasa_scheme_ranges").select("scheme_id,min_nominal,max_nominal,jasa_per_bulan").order("min_nominal"),
    supabase.from("loans").select("jasa_scheme_id"),
    supabase.from("fiscal_years").select("tahun,bulan_libur").eq("status", "terbuka").order("tahun"),
  ]);
  const k = (kop.data ?? {}) as Partial<Koperasi>;
  const s = (set.data ?? {}) as Settings;
  const signers = new Map<string, Signer>(((sig.data ?? []) as Signer[]).map((r) => [r.jabatan, r]));
  const rateRows = (rates.data ?? []) as Rate[];
  const schemes = (sch.data ?? []) as Scheme[];
  const ranges = (rng.data ?? []) as Range[];
  const usedIds = new Set<number>(((used.data ?? []) as { jasa_scheme_id: number | null }[]).map((r) => Number(r.jasa_scheme_id)));
  const years = (fy.data ?? []) as Fiscal[];
  const today = new Date().toISOString().slice(0, 10);
  const currentRateId = rateRows.find((r) => r.berlaku_mulai <= today)?.id;

  const describe = (c: Scheme) => {
    if (c.mode === "persen") return `${c.persen_per_bulan}% per bulan dari pokok awal`;
    if (c.mode === "kelipatan") return `${formatRupiah(c.jasa_per_kelipatan)} per bulan untuk setiap kelipatan ${formatRupiah(c.kelipatan_nominal)}`;
    return ranges.filter((r) => r.scheme_id === c.id).map((r) => `${formatRupiah(r.min_nominal)}–${r.max_nominal ? formatRupiah(r.max_nominal) : "∞"}: ${formatRupiah(r.jasa_per_bulan)}`).join(" · ");
  };
  const ro = !admin; // mode baca untuk Bendahara
  const fs = (children: React.ReactNode) => <fieldset disabled={ro} className="space-y-4">{children}</fieldset>;

  return (
    <>
      <PageHeader title="Pengaturan" description="Aturan yang dipakai seluruh perhitungan dan laporan." />
      {ro && <p className="mb-8 border-l-2 border-amber bg-white px-4 py-3 text-sm">Hanya Super Admin yang dapat mengubah pengaturan. Anda dapat melihat semuanya dan menetapkan bulan libur (bagian 8).</p>}

      <Section n={1} title="Identitas koperasi">
        <ActionForm action={saveKoperasi} submitLabel="Simpan" hideSubmit={ro}>
          {fs(<div className="grid max-w-3xl gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2"><Field label="Nama koperasi" name="nama" defaultValue={k.nama} required /></div>
            <Field label="Nomor badan hukum" name="badan_hukum" defaultValue={k.badan_hukum} />
            <Field label="Instansi" name="instansi" defaultValue={k.instansi} />
            <div className="sm:col-span-2"><Field label="Alamat" name="alamat" defaultValue={k.alamat} /></div>
            <Field label="Telepon" name="telepon" defaultValue={k.telepon} />
            <Field label="Kota (untuk tanda tangan)" name="kota_ttd" defaultValue={k.kota_ttd} />
          </div>)}
        </ActionForm>
      </Section>

      <Section n={2} title="Nama pengurus" note="Tercetak sebagai tanda tangan di PDF LPJ. Pengawas dan Sekretaris tidak perlu akun login.">
        <ActionForm action={savePengurus} submitLabel="Simpan" hideSubmit={ro}>
          {fs(<div className="max-w-3xl space-y-3">
            {(["pengawas", "ketua", "sekretaris", "bendahara"] as const).map((j) => (
              <div key={j} className="grid gap-3 sm:grid-cols-[8rem_1fr_12rem] sm:items-end">
                <p className="pb-2 text-sm font-medium capitalize">{j}</p>
                <Field label="Nama (dengan gelar)" name={`nama_${j}`} defaultValue={signers.get(j)?.nama} required />
                <Field label="NIP (opsional)" name={`nip_${j}`} defaultValue={signers.get(j)?.nip} />
              </div>
            ))}
          </div>)}
        </ActionForm>
      </Section>

      <Section n={3} title="Simpanan" note="Simpanan pokok berlaku untuk anggota baru berikutnya. Tarif simpanan wajib baru tidak mengubah setoran bulan-bulan yang sudah tercatat.">
        <div className="grid max-w-4xl gap-8 md:grid-cols-2">
          <ActionForm action={saveSimpananPokok} submitLabel="Simpan" hideSubmit={ro}>
            {fs(<Field label="Simpanan pokok (Rp)" name="simpanan_pokok_nominal" money defaultValue={s.simpanan_pokok_nominal} required />)}
          </ActionForm>
          <div>
            <p className="label">Simpanan wajib per bulan</p>
            <table className="mb-3 w-full text-sm"><tbody>
              {rateRows.map((r) => (
                <tr key={r.id} className="border-b border-line">
                  <td className="py-1.5">Mulai {formatBulan(r.berlaku_mulai)}{r.id === currentRateId && <span className="ml-2 text-ok">berlaku</span>}</td>
                  <td className="py-1.5 text-right tabular-nums">{formatRupiah(r.nominal)}</td>
                </tr>
              ))}
            </tbody></table>
            {admin && (
              <ActionForm action={addWajibRate} submitLabel="Tambah tarif baru" resetOnSuccess>
                <div className="grid grid-cols-2 gap-3">
                  <div><label className="label" htmlFor="wm">Berlaku mulai bulan</label><input id="wm" name="berlaku_mulai" type="month" required className="input" /></div>
                  <div><label className="label" htmlFor="wn">Nominal (Rp)</label><MoneyInput id="wn" name="nominal" required className="input" /></div>
                </div>
              </ActionForm>
            )}
          </div>
        </div>
      </Section>

      <Section n={4} title="Skema jasa pinjaman" note="Hanya satu skema aktif. Mengubah skema tidak mengubah angsuran dan jasa pinjaman yang sudah berjalan; skema baru hanya berlaku untuk pinjaman baru.">
        {schemes.length === 0 ? <p className="mb-4 text-sm text-danger">Belum ada skema jasa. Buat dan aktifkan satu skema sebelum pinjaman dapat dicatat.</p> : (
          <ul className="mb-5 divide-y divide-line border-y border-line">
            {schemes.map((c) => (
              <li key={c.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                <div>
                  <p className="font-medium">{c.nama}{c.is_active && <span className="ml-2 text-sm text-ok">aktif</span>}{usedIds.has(c.id) && <span className="ml-2 text-sm text-muted">dipakai pinjaman</span>}</p>
                  <p className="text-sm text-muted">{describe(c)}</p>
                </div>
                {admin && !c.is_active && (
                  <div className="flex gap-2">
                    <ActionForm action={activateScheme} submitLabel="Aktifkan" variant="quiet"><input type="hidden" name="id" value={c.id} /></ActionForm>
                    {!usedIds.has(c.id) && <ActionForm action={deleteScheme} submitLabel="Hapus" variant="danger" confirmText={`Hapus skema ${c.nama}?`}><input type="hidden" name="id" value={c.id} /></ActionForm>}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        {admin && <><h3 className="mb-2 font-medium">Buat skema baru</h3><SchemeForm /></>}
      </Section>

      <Section n={5} title="Bon (pinjaman jangka pendek)">
        <ActionForm action={saveBon} submitLabel="Simpan" hideSubmit={ro}>
          {fs(<div className="grid max-w-xl gap-4 sm:grid-cols-2">
            <Field label="Biaya jasa bon, flat (Rp)" name="biaya_jasa_bon" money defaultValue={s.biaya_jasa_bon} required />
            <Field label="Jatuh tempo bawaan (hari)" name="bon_jatuh_tempo_hari" type="number" min={1} defaultValue={s.bon_jatuh_tempo_hari} required />
          </div>)}
        </ActionForm>
      </Section>

      <Section n={6} title="Pinjaman dan pelunasan dipercepat" note="Jika angsuran terbayar kurang dari batas persen tenor, berlaku nilai 'di bawah batas'; selain itu 'di atas batas'. Dasar bawaan mengikuti kebiasaan koperasi: 5% × sisa pokok bila terbayar < 50%, 0 bila ≥ 50%. Bendahara tetap bisa mengubah nilai atau mengisi nominal manual saat transaksi.">
        <ActionForm action={savePinjaman} submitLabel="Simpan" hideSubmit={ro}>
          {fs(<>
            <div className="grid max-w-3xl gap-4 sm:grid-cols-3">
              <Field label="Tenor maksimal (bulan)" name="tenor_maks_bulan" type="number" min={1} defaultValue={s.tenor_maks_bulan} required />
              <Field label="Batas angsuran terbayar (%)" name="pinalti_batas_persen" type="number" step="0.01" min={0} defaultValue={s.pinalti_batas_persen} required />
              <div><label className="label" htmlFor="pd">Dasar hitung pinalti</label>
                <select id="pd" name="pinalti_dasar" defaultValue={String((set.data as Record<string, unknown> | null)?.pinalti_dasar ?? "persen_sisa_pokok")} className="input">
                  <option value="persen_sisa_pokok">Persen dari sisa pokok</option><option value="kali_jasa">Kali jasa bulanan</option>
                </select></div>
            </div>
            <div className="grid max-w-3xl gap-4 sm:grid-cols-4">
              <Field label="% sisa pokok, di bawah batas" name="pinalti_persen_di_bawah_batas" type="number" step="0.01" min={0} defaultValue={s.pinalti_persen_di_bawah_batas} required />
              <Field label="% sisa pokok, di atas batas" name="pinalti_persen_di_atas_batas" type="number" step="0.01" min={0} defaultValue={s.pinalti_persen_di_atas_batas} required />
              <Field label="× jasa, di bawah batas" name="pinalti_kali_di_bawah_batas" type="number" step="0.01" min={0} defaultValue={s.pinalti_kali_di_bawah_batas} required />
              <Field label="× jasa, di atas batas" name="pinalti_kali_di_atas_batas" type="number" step="0.01" min={0} defaultValue={s.pinalti_kali_di_atas_batas} required />
            </div>
          </>)}
        </ActionForm>
      </Section>

      <Section n={7} title="Pembagian SHU dan pembulatan" note="Dipakai saat Tutup Buku. Alokasi SHU harus berjumlah 100%, begitu pula pembagian dana jasa anggota. Hasil tutup buku yang sudah dibekukan tidak berubah bila pengaturan ini diubah kemudian.">
        <ActionForm action={saveShu} submitLabel="Simpan" hideSubmit={ro}>
          {fs(<>
            <div className="grid max-w-3xl gap-4 sm:grid-cols-4">
              <Field label="Dana cadangan / modal (%)" name="shu_pct_cadangan" type="number" step="0.01" min={0} defaultValue={s.shu_pct_cadangan} required />
              <Field label="Dana pengurus (%)" name="shu_pct_pengurus" type="number" step="0.01" min={0} defaultValue={s.shu_pct_pengurus} required />
              <Field label="Dana jasa anggota (%)" name="shu_pct_jasa_anggota" type="number" step="0.01" min={0} defaultValue={s.shu_pct_jasa_anggota} required />
              <Field label="Dana sosial (%)" name="shu_pct_sosial" type="number" step="0.01" min={0} defaultValue={s.shu_pct_sosial} required />
            </div>
            <div className="grid max-w-3xl gap-4 sm:grid-cols-2">
              <Field label="Dana jasa: berdasarkan modal (%)" name="jasa_pct_modal" type="number" step="0.01" min={0} defaultValue={s.jasa_pct_modal} required />
              <Field label="Dana jasa: berdasarkan partisipasi jasa (%)" name="jasa_pct_partisipasi" type="number" step="0.01" min={0} defaultValue={s.jasa_pct_partisipasi} required />
            </div>
            <div className="grid max-w-3xl gap-4 sm:grid-cols-3">
              <Field label="Pembulatan SHU anggota ke bawah (Rp)" name="shu_pembulatan_kelipatan" money defaultValue={s.shu_pembulatan_kelipatan} required />
              <Field label="Pembulatan dana pengurus (Rp)" name="dana_pengurus_pembulatan" money defaultValue={s.dana_pengurus_pembulatan} required />
              <Field label="Upah bendahara per bulan (Rp)" name="upah_bendahara_bulanan" money defaultValue={s.upah_bendahara_bulanan} required />
            </div>
          </>)}
        </ActionForm>
      </Section>

      <Section n={8} title="Bulan libur (tanpa potongan)" note="Simpanan wajib dan angsuran pinjaman tidak dipotong pada bulan ini (mis. bulan Lebaran), dan angsuran tidak dihitung berkurang. Tidak bisa dipilih bila bulan tersebut sudah memiliki setoran wajib atau angsuran.">
        {years.length === 0 ? <p className="text-sm text-muted">Belum ada tahun buku terbuka. Kunci data awal di menu Saldo awal terlebih dahulu.</p> : years.map((y) => (
          <ActionForm key={y.tahun} action={setBulanLibur} submitLabel="Simpan" className="max-w-md">
            <input type="hidden" name="tahun" value={y.tahun} />
            <label className="label" htmlFor={`bl${y.tahun}`}>Tahun {y.tahun}</label>
            <select id={`bl${y.tahun}`} name="bulan_libur" defaultValue={y.bulan_libur ?? ""} className="input">
              <option value="">Belum ditetapkan</option>
              {NAMA_BULAN.map((n, i) => <option key={n} value={i + 1}>{n}</option>)}
            </select>
          </ActionForm>
        ))}
      </Section>
    </>
  );
}
