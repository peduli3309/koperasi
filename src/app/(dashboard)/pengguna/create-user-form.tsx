"use client";

import { useActionState, useRef } from "react";
import { createUser, type ActionResult } from "./actions";
import { ALL_ROLES, ROLE_LABEL } from "@/lib/auth/roles";
import { useResultModal } from "@/components/result-modal";

export function CreateUserForm() {
  const ref = useRef<HTMLFormElement>(null);
  const modal = useResultModal();
  const [, action, pending] = useActionState<ActionResult | null, FormData>(async (prev, fd) => {
    try {
      const r = await createUser(prev, fd);
      modal?.showResult(r);
      if (r.ok) ref.current?.reset();
      return r;
    } catch (err) {
      const r: ActionResult = { ok: false, message: err instanceof Error ? err.message : "Terjadi kesalahan saat membuat akun." };
      modal?.showResult(r);
      return r;
    }
  }, null);

  return (
    <form ref={ref} action={action} className="grid gap-4 border border-line bg-white p-4 sm:grid-cols-2">
      <div>
        <label htmlFor="nama" className="label">Nama lengkap</label>
        <input id="nama" name="nama" required className="input" />
      </div>
      <div>
        <label htmlFor="email" className="label">Email</label>
        <input id="email" name="email" type="email" required className="input" />
      </div>
      <div>
        <label htmlFor="role" className="label">Peran</label>
        <select id="role" name="role" required defaultValue="" className="input">
          <option value="" disabled>Pilih peran</option>
          {ALL_ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
        </select>
      </div>
      <div>
        <label htmlFor="password" className="label">Kata sandi awal</label>
        <input id="password" name="password" type="password" minLength={8} required autoComplete="new-password" className="input" />
      </div>
      <div className="sm:col-span-2">
        <button disabled={pending} className="btn-primary">{pending ? "Membuat…" : "Buat akun"}</button>
      </div>
    </form>
  );
}
