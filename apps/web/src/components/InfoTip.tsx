"use client";

import { useEffect, useRef, useState } from "react";
import { Info } from "lucide-react";

/**
 * A small "i" icon that toggles an explanatory popover. Click to open,
 * click anywhere else (or Escape) to close — hover-only tooltips are
 * unusable on touch screens.
 */
export function InfoTip({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    function onDoc(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <span ref={ref} className="relative inline-flex">
      <button
        type="button"
        aria-label="More info"
        onClick={() => setOpen((o) => !o)}
        className={`rounded-full p-0.5 ${
          open ? "text-amber-500" : "text-gray-300 hover:text-gray-500"
        }`}
      >
        <Info className="h-3.5 w-3.5" />
      </button>
      {open && (
        <span className="absolute left-1/2 top-full z-30 mt-1.5 w-64 -translate-x-1/2 rounded-lg border border-gray-200 bg-white p-3 text-left text-xs font-normal normal-case leading-relaxed tracking-normal text-gray-600 shadow-lg">
          {text}
        </span>
      )}
    </span>
  );
}
