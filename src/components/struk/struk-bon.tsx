import { formatRupiah, formatTanggal } from "@/lib/format";

export type StrukBonData = {
  id: string;
  nama: string;
  nip: string;
  nominal: number;
  pokok_terbayar: number;
  sisa: number;
  jasa_dibayar: number;
  biaya_jasa: number;
  tanggal_pinjam: string;
  tanggal_jatuh_tempo: string;
  status: string;
  catatan?: string | null;
};

export function StrukBon({ data }: { data: StrukBonData }) {
  return (
    <div className="space-y-2.5 text-xs">
      <dl className="space-y-1">
        <div className="flex justify-between gap-2">
          <dt className="text-muted">No. Referensi</dt>
          <dd className="font-mono text-[11px]">{data.id.slice(0, 8).toUpperCase()}</dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt className="text-muted">Anggota</dt>
          <dd className="text-right font-medium">{data.nama}</dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt className="text-muted">NIP</dt>
          <dd className="tabular-nums">{data.nip || "-"}</dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt className="text-muted">Tanggal Pinjam</dt>
          <dd>{formatTanggal(data.tanggal_pinjam)}</dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt className="text-muted">Jatuh Tempo</dt>
          <dd>{formatTanggal(data.tanggal_jatuh_tempo)}</dd>
        </div>
      </dl>

      <div className="space-y-1 border-t border-line pt-2">
        <div className="flex justify-between gap-2">
          <dt className="text-muted">Nominal Bon</dt>
          <dd className="font-semibold tabular-nums">{formatRupiah(data.nominal)}</dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt className="text-muted">Pokok Terbayar</dt>
          <dd className="tabular-nums">{formatRupiah(data.pokok_terbayar)}</dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt className="text-muted">Sisa Bon</dt>
          <dd className="font-semibold tabular-nums">{formatRupiah(data.sisa)}</dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt className="text-muted">Jasa (jatuh tempo)</dt>
          <dd className="tabular-nums">{formatRupiah(data.biaya_jasa)}</dd>
        </div>
      </div>

      {data.catatan && (
        <div className="border-t border-line pt-2 text-[11px] text-muted">
          Catatan: {data.catatan}
        </div>
      )}
    </div>
  );
}