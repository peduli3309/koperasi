"use client";

export function PrintButton({ label = "Cetak" }: { label?: string }) {
  return <button type="button" onClick={() => window.print()} className="btn-quiet print:hidden">{label}</button>;
}
