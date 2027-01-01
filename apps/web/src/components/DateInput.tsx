"use client";

import { useRef } from "react";
import { formatDateLabel } from "@bankingbook/ui";
import { inputClass } from "./Modal";

/**
 * A date (or month) field that always reads "Nov 17, 1998" / "Nov 2026",
 * whatever the browser's own date format is. The visible part is a button;
 * clicking it opens the browser's native picker, which sits invisibly on top
 * and holds the real value (so forms, labels and tests still see an input).
 */
export function DateInput({
  value,
  onChange,
  type = "date",
  min,
  max,
  placeholder = "Select a date",
  clearable = false,
  className = inputClass,
  ariaLabel,
}: {
  value: string;
  onChange: (value: string) => void;
  type?: "date" | "month";
  min?: string;
  max?: string;
  placeholder?: string;
  /** Show a "Clear" link when there's a value (for optional dates). */
  clearable?: boolean;
  className?: string;
  ariaLabel?: string;
}) {
  const picker = useRef<HTMLInputElement>(null);
  const open = () => {
    const el = picker.current;
    if (!el) return;
    if (typeof el.showPicker === "function") {
      try {
        el.showPicker();
        return;
      } catch {
        /* not allowed here (e.g. not a user gesture): fall back to focus */
      }
    }
    el.focus();
  };

  return (
    <div className="flex items-center gap-2">
      <div className="relative min-w-0 flex-1">
        <button
          type="button"
          onClick={open}
          className={`${className} block w-full truncate text-left ${value ? "text-gray-900" : "text-gray-400"}`}
        >
          {value ? formatDateLabel(value) : placeholder}
        </button>
        <input
          ref={picker}
          type={type}
          tabIndex={-1}
          aria-label={ariaLabel}
          className="pointer-events-none absolute inset-0 h-full w-full opacity-0"
          value={value}
          min={min}
          max={max}
          // The browser's picker has its own Clear; a required date keeps its
          // value instead.
          onChange={(e) => {
            if (e.target.value || clearable) onChange(e.target.value);
          }}
        />
      </div>
      {clearable && value && (
        <button
          type="button"
          onClick={() => onChange("")}
          className="shrink-0 text-xs font-medium text-gray-500 hover:text-red-600"
        >
          Clear
        </button>
      )}
    </div>
  );
}
