"use client";

import { useEffect, type ReactNode } from "react";
import { X } from "lucide-react";

export function Modal({
  title,
  onClose,
  children,
  footer,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** Action row pinned below the scrolling body, for forms tall enough to
   *  scroll. A submit button here needs `form="<the form's id>"`, since it
   *  sits outside the form element in `children`. */
  footer?: ReactNode;
}) {
  // Close on Escape.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4"
      onClick={onClose}
    >
      {/* Bounded height with a scrolling body (same shape as
          ImportExpensesModal): a tall form — the quick-action editor with its
          icon and emoji grids open — otherwise runs off the viewport and its
          Save button becomes unreachable. The title row stays pinned. */}
      <div
        className="flex max-h-[85vh] w-full max-w-md flex-col rounded-2xl bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between px-6 pb-4 pt-6">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button
            onClick={onClose}
            className="-m-1 rounded-full p-1 text-gray-400 hover:bg-brand-100 hover:text-gray-600"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="overflow-y-auto px-6 pb-6">{children}</div>
        {footer && (
          <div className="shrink-0 rounded-b-2xl border-t border-gray-100 bg-white px-6 py-3">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

export function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-gray-500">
        {label}
      </span>
      {children}
    </label>
  );
}

export const inputClass =
  "w-full rounded-full border border-gray-200 px-4 py-2 text-sm outline-none focus:border-brand-400";

/* ------------------------------------------------------------------ */
/* Shared button styles — one palette across the app:                  */
/*   • brand blue, filled   = primary action (Add / Create / Save)    */
/*   • brand blue, outlined = neutral action (Select / Select all)    */
/*   • red     = destructive action (Delete)                           */
/* Borderless variants stay subtle and reveal their color on hover.    */
/* ------------------------------------------------------------------ */
export const btnPrimary =
  "rounded-full bg-brand px-4 py-2 text-sm font-semibold text-white hover:brightness-95 disabled:opacity-40";
export const btnSecondary =
  "rounded-full border border-brand-200 px-4 py-2 text-sm font-medium text-brand-600 hover:bg-brand-100 disabled:opacity-40";
export const btnDanger =
  "rounded-full bg-red-500 px-4 py-2 text-sm font-semibold text-white hover:bg-red-600 disabled:opacity-40";
export const btnGhost =
  "rounded-full px-4 py-2 text-sm font-medium text-gray-600 hover:bg-brand-100 hover:text-brand-600";
/** Icon buttons: edit reveals blue on hover; delete is always red. */
export const iconEdit =
  "rounded-full p-1 text-gray-400 hover:bg-brand-100 hover:text-brand-600";
export const iconDelete =
  "rounded-full p-1 text-red-500 hover:bg-red-50 hover:text-red-600";
