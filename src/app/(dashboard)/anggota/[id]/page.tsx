import Link from "next/link";
import { notFound } from "next/navigation";
import { requireProfile } from "@/lib/auth/session";
import { canWriteTransactions } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";
import { formatTanggal } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { ActionForm } from "@/components/action-form";
import { bayarTagihanAnggota, bebaskanTagihan, setMemberPin, updateMember } from "@/features/anggota/actions";
import { formatRupiah, NAMA_BULAN, todayJakarta } from "@/lib/format";

type Member = { id: string; nip: string; nama: string; status: string; tanggal_bergabung: string; tanggal_keluar: string | null; catatan: string | null };

export default async function AnggotaDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireProfile();
  const writer = canWriteTransactions(me.role);
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from("members").select("id,nip,nama,status,tanggal_bergabung,tanggal_keluar,catatan").eq("id", id).maybeSingle();
  if (!data) notFound();
  const m = data as Member;
  const { data: dueRows } = await supabase.from("v_member_dues").select("id,tahun,jenis,periode_bulan,nominal,lunas").eq("member_id", id).order("tahun").order("periode_bulan", { nullsFirst: true });
  const dues = (dueRows ?? []) as { id: string; tahun: number; jenis: string; periode_bulan: number | null; nominal: number; lunas: boolean }[];
  const unpaid = dues.filter((d) => !d.lunas);
  const unpaidTotal = unpaid.reduce((a, d) => a + Number(d.nominal), 0);

  return (
    <>
      <PageHeader title={m.nama} description={`NIP ${m.nip}`} action={<Link href="/anggota" className="btn-quiet">Kembali</Link>} />

      {m.status === "keluar" && (
        <p className="mb-6 border-l-2 border-amber bg-white px-4 py-3 text-sm">Anggota ini keluar pada {m.tanggal_keluar && formatTanggal(m.tanggal_keluar)}.</p>
      )}

      <section className="mb-10 max-w-2xl">
        <h2 className="font-display mb-3 text-lg font-semibold">Data anggota</h2>
        {writer ? (
          <ActionForm action={updateMember} submitLabel="Simpan perubahan">
            <input type="hidden" name="id" value={m.id} />
            <div className="grid gap-4 sm:grid-cols-2">
              <div><label className="label" htmlFor="nip">NIP</label><input id="nip" name="nip" defaultValue={m.nip} required className="input" /></div>
              <div><label className="label" htmlFor="nama">Nama</label><input id="nama" name="nama" defaultValue={m.nama} required className="input" /></div>
              <div><label className="label" htmlFor="tgl">Tanggal bergabung</label><input id="tgl" name="tanggal_bergabung" type="date" defaultValue={m.tanggal_bergabung} required className="input" /></div>
              <div className="sm:col-span-2"><label className="label" htmlFor="cat">Catatan</label><input id="cat" name="catatan" defaultValue={m.catatan ?? ""} className="input" /></div>
            </div>
          </ActionForm>
        ) : (
          <dl className="grid grid-cols-[10rem_1fr] gap-y-2 text-sm">
            <dt className="text-muted">Bergabung</dt><dd>{formatTanggal(m.tanggal_bergabung)}</dd>
            <dt className="text-muted">Catatan</dt><dd>{m.catatan || "—"}</dd>
          </dl>
        )}
      </section>

      {dues.length > 0 && (
        <section className="mb-10 max-w-2xl">
          <h2 className="font-display mb-1 text-lg font-semibold">Tagihan setoran awal</h2>
          <p className="mb-3 text-sm text-muted">Piutang setoran anggota baru. Modal baru diakui setelah dibayar.</p>
          <table className="mb-3 w-full text-left text-sm"><tbody>
            {dues.map((d) => (
              <tr key={d.id} className="border-b border-line">
                <td className="py-1.5 pr-4">{d.jenis === "simpanan_pokok" ? "Simpanan pokok" : `Simpanan wajib ${d.periode_bulan ? NAMA_BULAN[d.periode_bulan - 1] : ""} ${d.tahun}`}</td>
                <td className="py-1.5 pr-4 text-right tabular-nums">{formatRupiah(d.nominal)}</td>
                <td className="py-1.5 pr-4">{d.lunas ? <span className="text-ok">lunas</span> : <span className="text-danger">belum</span>}</td>
                <td className="py-1.5 text-right">{writer && !d.lunas && <ActionForm action={bebaskanTagihan} submitLabel="Bebaskan" variant="danger" confirmText="Bebaskan tagihan ini?"><input type="hidden" name="id" value={d.id} /><input type="hidden" name="member_id" value={m.id} /></ActionForm>}</td>
              </tr>
            ))}
          </tbody></table>
          {unpaid.length > 0 && <p className="mb-3 font-medium">Belum dibayar: <span className="tabular-nums text-danger">{formatRupiah(unpaidTotal)}</span></p>}
          {writer && unpaid.length > 0 && (
            <ActionForm action={bayarTagihanAnggota} submitLabel={`Catat pembayaran ${formatRupiah(unpaidTotal)}`}>
              <input type="hidden" name="member_id" value={m.id} />
              <label className="label" htmlFor="dt">Tanggal pembayaran</label>
              <input id="dt" name="tanggal" type="date" defaultValue={todayJakarta()} required className="input max-w-xs" />
            </ActionForm>
          )}
        </section>
      )}

      {writer && m.status === "aktif" && (
        <section className="max-w-md">
          <h2 className="font-display mb-1 text-lg font-semibold">PIN cek saldo</h2>
          <p className="mb-3 text-sm text-muted">Dipakai anggota (bersama NIP) di halaman publik. 6 digit angka. PIN tersimpan terenkripsi dan tidak bisa dilihat lagi; isi ulang untuk menggantinya.</p>
          <ActionForm action={setMemberPin} submitLabel="Simpan PIN" resetOnSuccess>
            <input type="hidden" name="member_id" value={m.id} />
            <label className="label" htmlFor="pin">PIN baru</label>
            <input id="pin" name="pin" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required autoComplete="off" className="input" />
          </ActionForm>
        </section>
      )}
    </>
  );
}
