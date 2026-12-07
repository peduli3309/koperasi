import type { Metadata } from "next";
import { Bricolage_Grotesque, Instrument_Sans } from "next/font/google";
import { ResultModalProvider } from "@/components/result-modal";
import "./globals.css";

const heading = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-heading" });
const body = Instrument_Sans({ subsets: ["latin"], variable: "--font-body" });

export const metadata: Metadata = {
  title: "Pencatatan & LPJ Koperasi",
  description: "Sistem pencatatan keuangan dan laporan pertanggungjawaban koperasi karyawan",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className={`${heading.variable} ${body.variable}`}>
      <body suppressHydrationWarning>
        <ResultModalProvider>{children}</ResultModalProvider>
      </body>
    </html>
  );
}
