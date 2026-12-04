// Helper umum untuk server action (bukan file "use server").
export type ActionResult = { ok: boolean; message: string };
export const ok = (message: string): ActionResult => ({ ok: true, message });
export const fail = (message: string): ActionResult => ({ ok: false, message });

export function dbFail(e: { code?: string; message: string }): ActionResult {
  if (e.code === "23505") return fail("Data duplikat: sudah pernah dicatat.");
  if (e.code === "42501") return fail("Anda tidak memiliki izin untuk tindakan ini.");
  return fail(e.message);
}

export const str = (v: FormDataEntryValue | null) => String(v ?? "").trim();
/** Angka bulat dari input form; NaN jika kosong/tidak valid. */
export const int = (v: FormDataEntryValue | null) => {
  const s = str(v);
  return s === "" ? NaN : Math.round(Number(s));
};
export const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
/** Angka (boleh desimal) dari input form; NaN jika kosong/tidak valid. */
export const num = (v: FormDataEntryValue | null) => {
  const s = str(v);
  return s === "" ? NaN : Number(s);
};
