import { requireProfile } from "@/lib/auth/session";
import { canWriteTransactions } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";
import { formatRupiah, todayJakarta } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { BonClientManager, type BonRow } from "@/features/bon/bon-client-manager";
import { bayarBon, createBon, deleteBon, konversiBon } from "@/features/bon/actions";

type Member = { id: string; nip: string; nama: string };

const FILTERS: Record<string, { label: string; statuses: string[] }> = {
  belum: { label: "Belum lunas", statuses: ["aktif", "jatuh_tempo"] },
  lunas: { label: "Lunas", statuses: ["lunas"] },
  konversi: { label: "Dikonversi", statuses: ["dikonversi"] },
  semua: { label: "Semua", statuses: ["aktif", "jatuh_tempo", "lunas", "dikonversi"] },
};

const STATUS: Record<string, { label: string; cls: string }> = {
  aktif: { label: "Aktif", cls: "text-ink" },
  jatuh_tempo: { label: "Jatuh tempo", cls: "text-danger" },
  lunas: { label: "Lunas", cls: "text-ok" },
  dikonversi: { label: "Dikonversi", cls: "text-muted" },
};

export default async function BonPage({
  searchParams,
}: {
  searchParams: Promise<{ f?: string; baru?: string }>;
}) {
  const me = await requireProfile();
  const writer = canWriteTransactions(me.role);
  const sp = await searchParams;
  const filter = FILTERS[sp.f ?? ""] ? (sp.f as string) : "belum";
  const supabase = await createClient();
  const today = todayJakarta();

  const [bonsRes, openRes, memRes, setRes] = await Promise.all([
    supabase
      .from("v_bons")
      .select(
        "id,nama,nominal,pokok_terbayar,sisa,jasa_dibayar,tanggal_pinjam,tanggal_jatuh_tempo,biaya_jasa,status,tanggal_terakhir,is_migrasi"
      )
      .in("status", FILTERS[filter].statuses)
      .order("tanggal_jatuh_tempo"),
    supabase.from("v_bons").select("status,piutang").in("status", ["aktif", "jatuh_tempo"]),
    supabase.from("members").select("id,nip,nama").eq("status", "aktif").order("nama"),
    supabase
      .from("app_settings")
      .select("biaya_jasa_bon,bon_jatuh_tempo_hari,tenor_maks_bulan")
      .maybeSingle(),
  ]);

  const bons = (bonsRes.data ?? []) as BonRow[];
  const open = (openRes.data ?? []) as { status: string; piutang: number }[];
  const members = (memRes.data ?? []) as Member[];
  const piutang = open.reduce((a, b) => a + Number(b.piutang), 0);
  const overdue = open.filter((b) => b.status === "jatuh_tempo");
  const tenorMaks = Number(setRes.data?.tenor_maks_bulan ?? 60);
  const jasaBon = Number(setRes.data?.biaya_jasa_bon ?? 0);
  const jatuhTempoHari = Number(setRes.data?.bon_jatuh_tempo_hari ?? 30);

  return (
    <>
      <PageHeader
        title="Bon"
        description="Pinjaman jangka pendek. Boleh dibayar sebagian; jasa flat hanya bila lewat jatuh tempo."
      />

      <dl className="mb-6 grid max-w-2xl grid-cols-3 gap-4 text-sm">
        <div>
          <dt className="text-muted">Piutang bon (sisa)</dt>
          <dd className="font-display text-xl font-semibold tabular-nums">
            {formatRupiah(piutang)}
          </dd>
        </div>
        <div>
          <dt className="text-muted">Belum lunas</dt>
          <dd className="font-display text-xl font-semibold">{open.length}</dd>
        </div>
        <div>
          <dt className="text-muted">Jatuh tempo</dt>
          <dd
            className={`font-display text-xl font-semibold ${
              overdue.length ? "text-danger" : ""
            }`}
          >
            {overdue.length}
          </dd>
        </div>
      </dl>

      <BonClientManager
        bons={bons}
        members={members}
        today={today}
        writer={writer}
        filter={filter}
        filters={FILTERS}
        statusMap={STATUS}
        jasaBon={jasaBon}
        jatuhTempoHari={jatuhTempoHari}
        tenorMaks={tenorMaks}
        createBon={createBon}
        bayarBon={bayarBon}
        konversiBon={konversiBon}
        deleteBon={deleteBon}
      />
    </>
  );
}