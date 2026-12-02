import { requireProfile } from "@/lib/auth/session";
import { ROLE_LABEL, type Role } from "@/lib/auth/roles";
import { PageHeader } from "@/components/page-header";

const FIRST_STEPS: Record<Role, string[]> = {
  super_admin: [
    "Buat akun Bendahara dan Ketua di menu Pengguna.",
    "Lengkapi profil koperasi, nama pengurus, dan skema jasa pinjaman di menu Pengaturan.",
    "Tetapkan bulan libur (tanpa potongan) untuk tahun berjalan.",
  ],
  bendahara: [
    "Pastikan Super Admin sudah mengaktifkan skema jasa pinjaman.",
    "Isi data anggota, lalu input saldo awal dan kunci data awal.",
    "Setelah data awal terkunci, mulai catat simpanan dan angsuran bulanan.",
  ],
  ketua: [
    "Ringkasan neraca, laporan berjalan, dan unduhan PDF LPJ akan muncul di halaman ini.",
  ],
};

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const me = await requireProfile();
  const { denied } = await searchParams;
  return (
    <>
      <PageHeader title="Ringkasan" description={`Masuk sebagai ${me.nama} (${ROLE_LABEL[me.role]})`} />
      {denied && (
        <p role="alert" className="mb-5 border-l-2 border-danger bg-white px-4 py-3 text-sm text-danger">
          Peran Anda tidak memiliki akses ke halaman tersebut.
        </p>
      )}
      <section>
        <h2 className="font-display text-lg font-semibold">Langkah berikutnya</h2>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm">
          {FIRST_STEPS[me.role].map((s) => <li key={s}>{s}</li>)}
        </ol>
        <p className="mt-6 text-sm text-muted">Neraca ringkas dan indikator keuangan akan tampil di sini setelah modul transaksi selesai.</p>
      </section>
    </>
  );
}
