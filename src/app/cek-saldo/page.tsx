import { PublicShell } from "@/components/public-shell";
import { CekSaldoForm } from "@/components/cek-saldo-form";

export const metadata = { title: "Cek saldo — Koperasi" };

export default function CekSaldoPage() {
  return (
    <PublicShell title="Cek saldo" intro="Masukkan NIP dan PIN dari Bendahara untuk melihat simpanan, pinjaman, dan bon Anda.">
      <CekSaldoForm />
    </PublicShell>
  );
}
