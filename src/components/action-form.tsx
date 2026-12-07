"use client";

import { Fragment, useState, useTransition } from "react";
import type { ActionResult } from "@/lib/action-result";
import { ResultDialog, useResultModal } from "@/components/result-modal";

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

/** Form untuk server action: menampilkan hasil lewat modal pop-up, mempertahankan isian saat gagal. */
export function ActionForm({ action, children, submitLabel, variant = "primary", resetOnSuccess, confirmText, className, disabled, hideSubmit, onSuccess }: Props) {
  const [pending, start] = useTransition();
  const [localState, setLocalState] = useState<ActionResult | null>(null);
  const [resetKey, setResetKey] = useState(0);
  const modal = useResultModal();
  const btn = variant === "primary" ? "btn-primary" : variant === "danger" ? "btn-quiet text-danger" : "btn-quiet";

  const showResult = (r: ActionResult) => {
    if (modal) modal.showResult(r);
    else setLocalState(r);
  };

  return (
    <form
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        if (confirmText && !window.confirm(confirmText)) return;
        const form = e.currentTarget;
        const fd = new FormData(form);
        start(async () => {
          try {
            const r = await action(fd);
            showResult(r);
            if (r.ok && resetOnSuccess) { form.reset(); setResetKey((k) => k + 1); }
            if (r.ok) onSuccess?.();
          } catch (err) {
            showResult({ ok: false, message: err instanceof Error ? err.message : "Terjadi kesalahan saat memproses permintaan." });
          }
        });
      }}
    >
      <Fragment key={resetKey}>{children}</Fragment>
      {!hideSubmit && (
        <div className="mt-3">
          <button type="submit" disabled={pending || disabled} className={btn}>{pending ? "Memproses…" : submitLabel}</button>
        </div>
      )}
      {!modal && localState && <ResultDialog result={localState} onClose={() => setLocalState(null)} />}
    </form>
  );
}
