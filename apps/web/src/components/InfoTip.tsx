"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Info } from "lucide-react";

/** An ⓘ button that explains a figure. Opens on hover, tap or keyboard;
 *  closes on leave, Escape or a tap elsewhere. Its bubble hangs from the
 *  icon's right edge, so it suits the top-right corner of a card. Line breaks
 *  in `text` are kept. */
export function InfoTip({ label, text }: { label: string; text: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  return (
    <span
      ref={ref}
      className="relative inline-flex"
      // Hover is for a mouse only: a tap also fires these, just before its click.
      onPointerEnter={(e) => e.pointerType === "mouse" && setOpen(true)}
      onPointerLeave={(e) => e.pointerType === "mouse" && setOpen(false)}
    >
      <button
        type="button"
        aria-label={`About ${label}`}
        aria-expanded={open}
        aria-describedby={open ? id : undefined}
        // A mouse already opened it by hovering, so its click keeps it open.
        onClick={(e) => {
          const mouse = (e.nativeEvent as PointerEvent).pointerType === "mouse";
          setOpen((o) => mouse || !o);
        }}
        onBlur={() => setOpen(false)}
        className="-m-1.5 rounded-full p-1.5 text-gray-400 hover:text-gray-600"
      >
        <Info className="h-4 w-4" />
      </button>
      {open && (
        // The padding bridges the gap, so moving onto the bubble keeps it open.
        <span className="absolute right-0 top-full z-20 w-64 pt-2">
          <span
            id={id}
            role="tooltip"
            className="block whitespace-pre-line rounded-xl bg-gray-900 px-3 py-2 text-left text-xs leading-relaxed text-white shadow-lg"
          >
            {text}
          </span>
        </span>
      )}
    </span>
  );
}
