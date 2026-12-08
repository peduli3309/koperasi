export type ActionResult<T = unknown> =
  | { ok: true; message: string; data?: T }
  | { ok: false; message: string };

export const ok = <T = unknown>(message: string, data?: T): ActionResult<T> =>
  data !== undefined ? { ok: true, message, data } : { ok: true, message };

export const fail = (message: string): ActionResult<never> => ({ ok: false, message });

export function dbFail(err: { message?: string; code?: string }): ActionResult<never> {
  return { ok: false, message: err.message || "Terjadi kesalahan pada database." };
}

export const str = (v: FormDataEntryValue | null): string =>
  typeof v === "string" ? v.trim() : "";

export const int = (v: FormDataEntryValue | null): number => {
  const n = Number(str(v));
  return Number.isFinite(n) ? Math.round(n) : NaN;
};

export const isDate = (v: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(v);