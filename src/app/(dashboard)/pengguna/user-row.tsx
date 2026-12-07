"use client";

import { useState, useTransition } from "react";
import { resetPassword, updateUser, type ActionResult } from "./actions";
import { ALL_ROLES, ROLE_LABEL, type Role } from "@/lib/auth/roles";
import { useResultModal } from "@/components/result-modal";

export type UserRowData = { id: string; email: string; nama: string; role: Role; is_active: boolean; isSelf: boolean };

export function UserRow({ user }: { user: UserRowData }) {
  const [pending, start] = useTransition();
  const [showReset, setShowReset] = useState(false);
  const [pw, setPw] = useState("");
  const modal = useResultModal();

  const run = (fn: () => Promise<ActionResult>) =>
    start(async () => {
      try {
        const r = await fn();
        modal?.showResult(r);
        if (r.ok) { setShowReset(false); setPw(""); }
      } catch (err) {
        modal?.showResult({ ok: false, message: err instanceof Error ? err.message : "Terjadi kesalahan saat memproses permintaan." });
      }
    });

  return (
    <tr className="border-b border-line align-top">
      <td className="py-3 pr-4">
        <p className="font-medium">{user.nama}{user.isSelf && <span className="ml-2 text-xs text-muted">(Anda)</span>}</p>
        <p className="text-sm text-muted">{user.email}</p>
      </td>
      <td className="py-3 pr-4">
        <select
          aria-label={`Peran ${user.nama}`}
          defaultValue={user.role}
          disabled={pending}
          onChange={(e) => run(() => updateUser(user.id, { role: e.target.value as Role }))}
          className="input w-auto"
        >
          {ALL_ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
        </select>
      </td>
      <td className="py-3 pr-4 text-sm">
        <span className={user.is_active ? "text-ok" : "text-danger"}>{user.is_active ? "Aktif" : "Nonaktif"}</span>
      </td>
      <td className="py-3">
        <div className="flex flex-wrap gap-2">
          <button disabled={pending} onClick={() => run(() => updateUser(user.id, { is_active: !user.is_active }))} className="btn-quiet">
            {user.is_active ? "Nonaktifkan" : "Aktifkan"}
          </button>
          <button disabled={pending} onClick={() => setShowReset((v) => !v)} className="btn-quiet">Atur ulang sandi</button>
        </div>
        {showReset && (
          <div className="mt-2 flex gap-2">
            <input type="password" minLength={8} value={pw} onChange={(e) => setPw(e.target.value)}
                   placeholder="Sandi baru (min. 8)" autoComplete="new-password" className="input" aria-label="Sandi baru" />
            <button disabled={pending || pw.length < 8} onClick={() => run(() => resetPassword(user.id, pw))} className="btn-primary">Simpan</button>
          </div>
        )}
      </td>
    </tr>
  );
}
