import Link from "next/link";
import { requireProfile } from "@/lib/auth/session";
import { canWriteTransactions } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";
import { formatTanggal } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { ActionForm } from "@/components/action-form";
import { createMember, importMembers } from "@/features/anggota/actions";

type Row = { id: string; nip: string; nama: string; status: string; tanggal_bergabung: string; tanggal_keluar: string | null };

export default async function AnggotaPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string }> }) {
  const me = await requireProfile();
  const writer = canWriteTransactions(me.role);
  const { q = "", status = "" } = await searchParams;
  const supabase = await createClient();

  let query = supabase.from("members").select("id,nip,nama,status,tanggal_bergabung,tanggal_keluar").order("nama");
  if (status === "aktif" || status === "keluar") query = query.eq("status", status);
  const term = q.replace(/[,()%*]/g, " ").trim();
  if (term) query = query.or(`nama.ilike.%${term}%,nip.ilike.%${term}%`);

  const [{ data }, aktif, keluar] = await Promise.all([
    query,
    supabase.from("members").select("id", { count: "exact", head: true }).eq("status", "aktif"),
    supabase.from("members").select("id", { count: "exact", head: true }).eq("status", "keluar"),
  ]);
  const rows = (data ?? []) as Row[];

  return (
    <>
      <PageHeader title="Anggota" description={`${aktif.count ?? 0} aktif · ${keluar.count ?? 0} sudah keluar`} />

      {writer && (
        <section className="mb-8 space-y-3">
          <details className="border border-line bg-white p-4">
            <summary className="cursor-pointer font-medium">Tambah anggota</summary>
            <ActionForm action={createMember} submitLabel="Tambah" resetOnSuccess className="mt-4">
              <div className="grid gap-4 sm:grid-cols-3">
                <div><label className="label" htmlFor="nip">NIP</label><input id="nip" name="nip" required className="input" /></div>
                <div><label className="label" htmlFor="nama">Nama (dengan gelar)</label><input id="nama" name="nama" required className="input" /></div>
                <div><label className="label" htmlFor="tgl">Tanggal bergabung</label><input id="tgl" name="tanggal_bergabung" type="date" required className="input" /></div>
              </div>
            </ActionForm>
          </details>
          <details className="border border-line bg-white p-4">
            <summary className="cursor-pointer font-medium">Impor dari Excel</summary>
            <ActionForm action={importMembers} submitLabel="Impor" className="mt-4">
              <p className="mb-2 text-sm text-muted">Salin kolom <b>NIP, Nama, Tanggal bergabung (yyyy-mm-dd)</b> dari Excel lalu tempel. Kolom tanggal boleh dikosongkan; akan memakai tanggal bawaan di bawah.</p>
              <textarea name="data" rows={6} className="input font-mono" placeholder={"198501012010011001\tNama Lengkap, S.ST\t2015-01-01"} />
              <div className="mt-3 max-w-xs"><label className="label" htmlFor="tdef">Tanggal bawaan</label><input id="tdef" name="tanggal_default" type="date" className="input" /></div>
            </ActionForm>
          </details>
        </section>
      )}

      <form className="mb-4 flex flex-wrap gap-2" role="search">
        <input name="q" defaultValue={q} placeholder="Cari nama atau NIP" className="input max-w-xs" aria-label="Cari anggota" />
        <select name="status" defaultValue={status} className="input w-auto" aria-label="Status">
          <option value="">Semua status</option><option value="aktif">Aktif</option><option value="keluar">Keluar</option>
        </select>
        <button className="btn-quiet">Cari</button>
      </form>

      {rows.length === 0 ? (
        <p className="text-sm text-muted">{q || status ? "Tidak ada anggota yang cocok." : "Belum ada anggota. Tambahkan atau impor dari Excel."}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b-2 border-ink"><tr>
              <th className="py-2 pr-4 font-medium">NIP</th><th className="py-2 pr-4 font-medium">Nama</th>
              <th className="py-2 pr-4 font-medium">Status</th><th className="py-2 font-medium">Bergabung</th>
            </tr></thead>
            <tbody>
              {rows.map((m) => (
                <tr key={m.id} className="border-b border-line">
                  <td className="py-2.5 pr-4 tabular-nums">{m.nip}</td>
                  <td className="py-2.5 pr-4"><Link href={`/anggota/${m.id}`} className="font-medium underline-offset-4 hover:underline">{m.nama}</Link></td>
                  <td className="py-2.5 pr-4">{m.status === "aktif" ? <span className="text-ok">Aktif</span> : <span className="text-muted">Keluar {m.tanggal_keluar && formatTanggal(m.tanggal_keluar)}</span>}</td>
                  <td className="py-2.5">{formatTanggal(m.tanggal_bergabung)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
