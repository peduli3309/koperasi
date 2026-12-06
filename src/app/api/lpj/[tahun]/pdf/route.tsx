import { renderToBuffer } from "@react-pdf/renderer";
import { getSessionProfile } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { LpjDocument } from "@/pdf/lpj-document";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** PDF LPJ tahun yang sudah ditutup buku. Boleh diunduh Super Admin, Bendahara, dan Ketua (RLS tetap berlaku). */
export async function GET(_req: Request, { params }: { params: Promise<{ tahun: string }> }) {
  const me = await getSessionProfile();
  if (!me) return new Response("Silakan masuk terlebih dahulu.", { status: 401 });
  const year = Number((await params).tahun);
  if (!Number.isInteger(year)) return new Response("Tahun tidak valid.", { status: 400 });

  const supabase = await createClient();
  const [snap, mem] = await Promise.all([
    supabase.from("closing_snapshots").select("*").eq("tahun", year).maybeSingle(),
    supabase.from("closing_member_snapshots").select("*").eq("tahun", year).order("nama"),
  ]);
  if (!snap.data) return new Response(`Tahun buku ${year} belum ditutup.`, { status: 404 });

  const buffer = await renderToBuffer(<LpjDocument snap={snap.data} members={mem.data ?? []} />);
  return new Response(new Uint8Array(buffer), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="LPJ_${year}.pdf"`, "Cache-Control": "no-store" },
  });
}
