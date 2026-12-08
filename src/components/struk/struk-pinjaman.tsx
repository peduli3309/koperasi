import { formatRupiah, formatTanggal } from "@/lib/format";

export type StrukPinjamanData = {
  id: string;
  nama: string;
  nip: string;
  sumber: string;
  tanggal_mulai: string;
  pokok: number;
  tenor_bulan: number;
  angsuran_pokok: number;
  jasa_bulanan: number;
  pokok_terbayar: number;
  jasa_terbayar: number;
  sisa_pokok: number;
  sisa_bulan: number;
  bulan_terbayar: number;
  status: string;
  catatan?: string | null;
};

export function StrukPinjaman({ data }: { data: StrukPinjamanData }) {
  const angsuranBln = Number(data.angsuran_pokok) + Number(data.jasa_bulanan);

  return (
    <div className="space-y-4">
      <dl className="space-y-2">
        <div className="flex justify-between gap-4">
          <dt className="text-muted">No. Referensi</dt>
          <dd className="font-mono text-xs">{data.id.slice(0, 8).toUpperCase()}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-muted">Anggota</dt>
          <dd className="text-right font-medium">{data.nama}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-muted">NIP</dt>
          <dd className="tabular-nums">{data.nip}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-muted">Tanggal Mulai</dt>
          <dd>{data.sumber === "migrasi" ? "Saldo awal" : formatTanggal(data.tanggal_mulai)}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-muted">Tenor</dt>
          <dd className="tabular-nums">{data.tenor_bulan} bulan</dd>
        </div>
      </dl>

      <div className="space-y-2 border-t border-line pt-3">
        <div className="flex justify-between gap-4">
          <dt className="text-muted">Pokok Pinjaman</dt>
          <dd className="font-semibold tabular-nums">{formatRupiah(data.pokok)}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-muted">Angsuran Pokok / Bln</dt>
          <dd className="tabular-nums">{formatRupiah(data.angsuran_pokok)}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-muted">Jasa / Bln</dt>
          <dd className="tabular-nums">{formatRupiah(data.jasa_bulanan)}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-muted">Total Angsuran / Bln</dt>
          <dd className="font-semibold tabular-nums">{formatRupiah(angsuranBln)}</dd>
        </div>
      </div>

      <div className="space-y-2 border-t border-line pt-3">
        <div className="flex justify-between gap-4">
          <dt className="text-muted">Pokok Terbayar</dt>
          <dd className="tabular-nums">{formatRupiah(data.pokok_terbayar)}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-muted">Sisa Pokok</dt>
          <dd className="font-semibold tabular-nums">{formatRupiah(data.sisa_pokok)}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-muted">Progres Tenor</dt>
          <dd className="tabular-nums">
            {data.status === "lunas"
              ? "Lunas"
              : `${data.bulan_terbayar}/${data.tenor_bulan} bln (${data.sisa_bulan} bln lagi)`}
          </dd>
        </div>
      </div>

      {data.catatan && (
        <div className="border-t border-line pt-3 text-xs text-muted">
          Catatan: {data.catatan}
        </div>
      )}

      <div className="mt-8 grid grid-cols-2 gap-6 pt-4 text-center text-xs">
        <div>
          <p className="text-muted">Peminjam</p>
          <div className="mt-12 border-b border-line" />
          <p className="mt-1 font-medium">{data.nama}</p>
        </div>
        <div>
          <p className="text-muted">Bendahara</p>
          <div className="mt-12 border-b border-line" />
          <p className="mt-1 font-medium">Petugas Koperasi</p>
        </div>
      </div>
    </div>
  );
}