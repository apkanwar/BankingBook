"use client";

import { useState, useRef, useEffect } from "react";
import { inputClass } from "./Modal";

interface ComboboxProps {
  value: string;
  onChange: (v: string) => void;
  options: string[];
  placeholder?: string;
  /** Show a "+ Add ‹query›" row when the typed value isn't an existing option. */
  allowCreate?: boolean;
  /** Optional colored dot per option (e.g. category colors). */
  colorFor?: (option: string) => string;
}

export function Combobox({
  value,
  onChange,
  options,
  placeholder,
  allowCreate = false,
  colorFor,
}: ComboboxProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(value);
  const [prevValue, setPrevValue] = useState(value);
  const ref = useRef<HTMLDivElement>(null);

  // Resync the local edit buffer when the controlled `value` changes
  // externally (e.g. opening a different row). Done in render rather than an
  // effect so it applies before paint without an extra commit.
  if (value !== prevValue) {
    setPrevValue(value);
    setQuery(value);
  }

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const q = query.trim().toLowerCase();
  const filtered = options.filter((o) => o.toLowerCase().includes(q));
  const exact = options.some((o) => o.toLowerCase() === q);
  const showCreate = allowCreate && q.length > 0 && !exact;

  function pick(v: string) {
    onChange(v);
    setQuery(v);
    setOpen(false);
  }

  return (
    <div ref={ref} className="relative">
      <input
        className={inputClass}
        placeholder={placeholder}
        value={query}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setQuery(e.target.value);
          onChange(e.target.value);
          setOpen(true);
        }}
      />
      {open && (filtered.length > 0 || showCreate) && (
        <ul className="absolute z-10 mt-1 max-h-52 w-full overflow-auto rounded-lg border border-gray-200 bg-white py-1 shadow-lg">
          {filtered.map((o) => (
            <li key={o}>
              <button
                type="button"
                onClick={() => pick(o)}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm hover:bg-gray-50"
              >
                {colorFor && (
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ background: colorFor(o) }}
                  />
                )}
                {o}
              </button>
            </li>
          ))}
          {showCreate && (
            <li>
              <button
                type="button"
                onClick={() => pick(query.trim())}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm font-medium text-brand-600 hover:bg-brand-50"
              >
                + Add “{query.trim()}”
              </button>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
