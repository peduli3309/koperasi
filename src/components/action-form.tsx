"use client";

import { Fragment, useState, useTransition } from "react";
import type { ActionResult } from "@/lib/action-result";

type Props = {
  action: (fd: FormData) => Promise<ActionResult>;
  children?: React.ReactNode;
  submitLabel: string;
  variant?: "primary" | "quiet" | "danger";
  resetOnSuccess?: boolean;
  confirmText?: string;
  className?: string;
  disabled?: boolean;
  hideSubmit?: boolean;
  /** Dipanggil setelah aksi berhasil (mis. mengosongkan state form terkendali). */
  onSuccess?: () => void;
};

/** Form untuk server action: menampilkan hasil, mempertahankan isian saat gagal. */
export function ActionForm({ action, children, submitLabel, variant = "primary", resetOnSuccess, confirmText, className, disabled, hideSubmit, onSuccess }: Props) {
  const [pending, start] = useTransition();
  const [state, setState] = useState<ActionResult | null>(null);
  const [resetKey, setResetKey] = useState(0);
  const btn = variant === "primary" ? "btn-primary" : variant === "danger" ? "btn-quiet text-danger" : "btn-quiet";

  return (
    <form
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        if (confirmText && !window.confirm(confirmText)) return;
        const form = e.currentTarget;
        const fd = new FormData(form);
        start(async () => {
          const r = await action(fd);
          setState(r);
          if (r.ok && resetOnSuccess) { form.reset(); setResetKey((k) => k + 1); }
          if (r.ok) onSuccess?.();
        });
      }}
    >
      <Fragment key={resetKey}>{children}</Fragment>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        {!hideSubmit && <button type="submit" disabled={pending || disabled} className={btn}>{pending ? "Memproses…" : submitLabel}</button>}
        {state && <p role="status" className={`text-sm ${state.ok ? "text-ok" : "text-danger"}`}>{state.message}</p>}
      </div>
    </form>
  );
}
