import { renderToBuffer } from "@react-pdf/renderer";
import { getSessionProfile } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { LpjDocument } from "@/pdf/lpj-document";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** PDF LPJ tahun yang sudah ditutup buku. Boleh diunduh Super Admin, Bendahara, dan Ketua (RLS tetap berlaku). */
export async function GET(_req: Request, { params }: { params: Promise<{ tahun: string }> }) {
  try {
    const me = await getSessionProfile();
    if (!me) return new Response("Silakan masuk terlebih dahulu.", { status: 401 });
    const year = Number((await params).tahun);
    if (!Number.isInteger(year)) return new Response("Tahun tidak valid.", { status: 400 });

    const supabase = await createClient();
    const [snap, mem] = await Promise.all([
      supabase.from("closing_snapshots").select("*").eq("tahun", year).maybeSingle(),
      supabase.from("closing_member_snapshots").select("*").eq("tahun", year).order("nama"),
    ]);
    if (snap.error) {
      console.error("PDF LPJ snapshot query error:", snap.error);
      return new Response(`Gagal membaca snapshot tutup buku: ${snap.error.message}`, { status: 500 });
    }
    if (mem.error) {
      console.error("PDF LPJ member snapshot query error:", mem.error);
      return new Response(`Gagal membaca data anggota tutup buku: ${mem.error.message}`, { status: 500 });
    }
    if (!snap.data) return new Response(`Tahun buku ${year} belum ditutup.`, { status: 404 });

    const buffer = await renderToBuffer(<LpjDocument snap={snap.data} members={mem.data ?? []} />);
    return new Response(new Uint8Array(buffer), {
      headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="LPJ_${year}.pdf"`, "Cache-Control": "no-store" },
    });
  } catch (err) {
    console.error("PDF LPJ render error:", err);
    const message = err instanceof Error ? err.message : String(err);
    return new Response(`Gagal membuat PDF LPJ: ${message}`, { status: 500 });
  }
}
