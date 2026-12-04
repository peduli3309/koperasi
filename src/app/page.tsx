import { PublicShell } from "@/components/public-shell";
import { Calculator } from "@/components/calculator";

export default function HomePage() {
  return (
    <PublicShell title="Simulasi pinjaman" intro="Hitung perkiraan angsuran bulanan (pokok + jasa) sebelum mengajukan pinjaman ke koperasi.">
      <Calculator />
    </PublicShell>
  );
}
