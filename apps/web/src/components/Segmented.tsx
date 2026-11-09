"use client";

/** A pill-shaped two-or-more-way switch (same look as the Profile tabs). */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
}: {
  value: T;
  onChange: (v: T) => void;
  options: readonly (readonly [T, string])[];
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex gap-1 rounded-full bg-gray-100 p-1">
      {options.map(([v, text]) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={value === v}
          onClick={() => onChange(v)}
          className={`flex-1 rounded-full px-3 py-1.5 text-sm font-medium transition-colors ${
            value === v ? "bg-white text-brand-700 shadow-sm" : "text-gray-600 hover:bg-brand-100"
          }`}
        >
          {text}
        </button>
      ))}
    </div>
  );
}
