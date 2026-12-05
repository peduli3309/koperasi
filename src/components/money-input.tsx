"use client";

import { useState } from "react";

type Props = {
  name?: string;
  id?: string;
  defaultValue?: string | number | null;
  /** Mode terkendali: nilai berupa digit saja ("1500000"). */
  value?: string;
  onValueChange?: (digits: string) => void;
  required?: boolean;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
  "aria-label"?: string;
};

/** Input nominal rupiah dengan pemisah ribuan saat mengetik. Nilai terkirim ke form berupa angka polos. */
export function MoneyInput({ name, id, defaultValue, value, onValueChange, required, disabled, placeholder, className = "input", ...rest }: Props) {
  const [inner, setInner] = useState(String(defaultValue ?? "").replace(/\D/g, ""));
  const raw = value !== undefined ? value : inner;
  const shown = raw ? Number(raw).toLocaleString("id-ID") : "";

  return (
    <>
      <input
        id={id} type="text" inputMode="numeric" autoComplete="off" value={shown} required={required} disabled={disabled}
        placeholder={placeholder} className={`${className} tabular-nums`} aria-label={rest["aria-label"]}
        onChange={(e) => {
          const digits = e.target.value.replace(/\D/g, "").replace(/^0+(?=\d)/, "").slice(0, 14);
          if (value === undefined) setInner(digits);
          onValueChange?.(digits);
        }}
      />
      {name && <input type="hidden" name={name} value={raw} disabled={disabled} />}
    </>
  );
}
