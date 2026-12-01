"use client";
import { useState } from "react";
import { SlidersHorizontal } from "lucide-react";

/** Filters sit behind a button on phones (so results are visible first) and are always shown on large screens. */
export function CollapsibleFilters({ activeCount, children }: { activeCount: number; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-card bg-surface p-4 shadow-soft lg:p-5">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls="filter-panel"
        className="flex h-12 w-full items-center justify-between rounded-2xl text-lg font-extrabold lg:pointer-events-none lg:h-auto">
        <span className="flex items-center gap-2"><SlidersHorizontal className="h-5 w-5 text-forest" aria-hidden="true" />Filters{activeCount > 0 && <span className="rounded-control bg-forest px-2 py-0.5 text-xs text-white">{activeCount}</span>}</span>
        <span className="text-sm font-bold text-forest lg:hidden">{open ? "Hide" : "Show"}</span>
      </button>
      <div id="filter-panel" className={`${open ? "block" : "hidden"} mt-4 lg:block`}>{children}</div>
    </div>
  );
}
