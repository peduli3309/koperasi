"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { ActionResult } from "@/lib/action-result";

type ResultModalContextValue = {
  showResult: (result: ActionResult) => void;
};

const ResultModalContext = createContext<ResultModalContextValue | null>(null);

export function useResultModal() {
  return useContext(ResultModalContext);
}

export function ResultDialog({ result, onClose }: { result: ActionResult | null; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const el = dialogRef.current;
    if (!el || !result) return;
    if (!el.open) el.showModal();
    return () => {
      if (el.open) el.close();
    };
  }, [result]);

  if (!result) return null;

  const isSuccess = result.ok;

  return (
    <dialog
      ref={dialogRef}
      role={isSuccess ? "dialog" : "alertdialog"}
      aria-modal="true"
      aria-labelledby="result-modal-title"
      aria-describedby="result-modal-desc"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") e.stopPropagation();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-md overflow-hidden rounded-lg border border-line bg-white p-0 text-ink shadow-xl backdrop:bg-black/50"
    >
      <div className={`h-1.5 w-full ${isSuccess ? "bg-ok" : "bg-danger"}`} />
      <div className="p-6" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
              isSuccess ? "bg-ok/10 text-ok" : "bg-danger/10 text-danger"
            }`}
          >
            {isSuccess ? (
              <svg viewBox="0 0 20 20" fill="currentColor" className="h-5 w-5">
                <path
                  fillRule="evenodd"
                  d="M16.704 5.29a1 1 0 0 1 .006 1.414l-7.25 7.3a1 1 0 0 1-1.42 0l-3.25-3.27a1 1 0 1 1 1.418-1.41l2.54 2.556 6.542-6.584a1 1 0 0 1 1.414-.006Z"
                  clipRule="evenodd"
                />
              </svg>
            ) : (
              <svg viewBox="0 0 20 20" fill="currentColor" className="h-5 w-5">
                <path
                  fillRule="evenodd"
                  d="M8.485 2.495c.673-1.167 2.357-1.167 3.03 0l6.28 10.875c.673 1.167-.17 2.625-1.516 2.625H3.72c-1.347 0-2.189-1.458-1.515-2.625L8.485 2.495ZM10 6a.75.75 0 0 1 .75.75v3.5a.75.75 0 0 1-1.5 0v-3.5A.75.75 0 0 1 10 6Zm0 7.75a.875.875 0 1 0 0-1.75.875.875 0 0 0 0 1.75Z"
                  clipRule="evenodd"
                />
              </svg>
            )}
          </span>
          <div className="min-w-0 flex-1">
            <h2
              id="result-modal-title"
              className={`font-display text-lg font-semibold ${isSuccess ? "text-ink" : "text-danger"}`}
            >
              {isSuccess ? "Proses Berhasil" : "Proses Gagal"}
            </h2>
            <p id="result-modal-desc" className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink">
              {result.message}
            </p>
          </div>
        </div>
        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className={
              isSuccess
                ? "btn-primary min-w-24"
                : "btn min-w-24 bg-danger text-white hover:opacity-90"
            }
          >
            {isSuccess ? "OK" : "Tutup"}
          </button>
        </div>
      </div>
    </dialog>
  );
}

export function ResultModalProvider({ children }: { children: React.ReactNode }) {
  const [result, setResult] = useState<ActionResult | null>(null);
  const showResult = useCallback((r: ActionResult) => setResult(r), []);
  const clearResult = useCallback(() => setResult(null), []);

  return (
    <ResultModalContext.Provider value={{ showResult }}>
      {children}
      <ResultDialog result={result} onClose={clearResult} />
    </ResultModalContext.Provider>
  );
}
