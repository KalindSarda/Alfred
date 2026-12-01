import { useState } from "react";
import type { DataColor } from "../mosaic";
import { Sheet } from "./ui";

const SWATCHES: { id: DataColor; label: string; bg: string }[] = [
  { id: "blue", label: "Blue", bg: "bg-d-blue" },
  { id: "indigo", label: "Indigo", bg: "bg-d-indigo" },
  { id: "purple", label: "Purple", bg: "bg-d-purple" },
  { id: "pink", label: "Pink", bg: "bg-d-pink" },
  { id: "red", label: "Red", bg: "bg-d-red" },
  { id: "orange", label: "Orange", bg: "bg-d-orange" },
  { id: "yellow", label: "Gold", bg: "bg-d-yellow" },
  { id: "green", label: "Green", bg: "bg-d-green" },
  { id: "mint", label: "Mint", bg: "bg-d-mint" },
  { id: "teal", label: "Teal", bg: "bg-d-teal" },
  { id: "gray", label: "Silver", bg: "bg-d-gray" },
  { id: "brown", label: "Brown", bg: "bg-d-brown" },
];

/** Compact swatch row: shows the selected colour beside the label and opens a pop-up picker on click. */
export function DataColorPicker({
  value,
  onChange,
  label = "Colour",
}: {
  value: DataColor | null;
  onChange: (color: DataColor | null) => void;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const current = SWATCHES.find((s) => s.id === value) ?? null;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-medium text-soft">{label}</span>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex min-h-10 items-center gap-2 rounded-xl border border-line bg-surface px-3 text-xs font-bold text-ink hover:bg-hover"
        >
          <span
            aria-hidden="true"
            className={`size-4 rounded-full border border-line ${current ? current.bg : "bg-sunk"}`}
          />
          <span>{current ? current.label : "Auto"}</span>
        </button>
      </div>

      {open && (
        <Sheet title={`Choose ${label.toLowerCase()}`} onClose={() => setOpen(false)}>
          <div className="space-y-3">
            <div className="grid grid-cols-4 gap-2.5">
              {SWATCHES.map((s) => {
                const selected = value === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      onChange(s.id);
                      setOpen(false);
                    }}
                    className={`flex min-h-12 flex-col items-center justify-center gap-1 rounded-2xl border p-2 text-xs font-bold transition-colors ${
                      selected ? "border-brand bg-surface text-ink ring-2 ring-brand" : "border-line bg-card text-soft hover:bg-hover"
                    }`}
                  >
                    <span aria-hidden="true" className={`size-5 rounded-full ${s.bg}`} />
                    <span>{s.label}</span>
                  </button>
                );
              })}
            </div>
            {value !== null && (
              <button
                type="button"
                onClick={() => {
                  onChange(null);
                  setOpen(false);
                }}
                className="min-h-11 w-full rounded-xl border border-line bg-surface text-xs font-bold text-soft hover:text-ink"
              >
                Reset to automatic
              </button>
            )}
          </div>
        </Sheet>
      )}
    </div>
  );
}
