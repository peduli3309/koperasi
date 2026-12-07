import fs from "node:fs";
import path from "node:path";
import { registerStdFonts } from "pdfkit";
import Helvetica from "pdfkit/standard-fonts/Helvetica";
import HelveticaBold from "pdfkit/standard-fonts/HelveticaBold";
import HelveticaOblique from "pdfkit/standard-fonts/HelveticaOblique";
import HelveticaBoldOblique from "pdfkit/standard-fonts/HelveticaBoldOblique";
import { renderToBuffer } from "@react-pdf/renderer";
import { getSessionProfile } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { LpjDocument } from "@/pdf/lpj-document";

registerStdFonts(Helvetica, HelveticaBold, HelveticaOblique, HelveticaBoldOblique);

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function loadOptionalLogo(): string | null {
  for (const [file, mime] of [["logo-koperasi.png", "image/png"], ["logo-koperasi.jpg", "image/jpeg"], ["logo-koperasi.jpeg", "image/jpeg"]] as const) {
    const full = path.join(process.cwd(), "public", file);
    if (fs.existsSync(full)) {
      return `data:${mime};base64,${fs.readFileSync(full).toString("base64")}`;
    }
  }
  return null;
}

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

    const logoDataUrl = loadOptionalLogo();
    const buffer = await renderToBuffer(<LpjDocument snap={snap.data} members={mem.data ?? []} logoDataUrl={logoDataUrl} />);
    return new Response(new Uint8Array(buffer), {
      headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="LPJ_${year}.pdf"`, "Cache-Control": "no-store" },
    });
  } catch (err) {
    console.error("PDF LPJ render error:", err);
    const message = err instanceof Error ? err.message : String(err);
    return new Response(`Gagal membuat PDF LPJ: ${message}`, { status: 500 });
  }
}
