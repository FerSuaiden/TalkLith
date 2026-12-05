'use client';
import { useState, type ReactNode } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';

/**
 * A grid of question cards that shows one row of three and expands on request, so a section keeps its height as
 * more questions are added. Put anything that must stay visible (the free question) in the first three items.
 */
export function ExpandableGrid({
  items,
  perRow = 3,
  label,
}: {
  items: ReactNode[];
  perRow?: number;
  label: string;
}) {
  const [open, setOpen] = useState(false);
  const extra = items.length - perRow;
  return (
    <>
      <div className="q-grid">{open || extra <= 0 ? items : items.slice(0, perRow)}</div>
      {extra > 0 && (
        <button
          type="button"
          className="q-expand"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {open ? (
            <>
              Show fewer <ChevronUp size={16} aria-hidden />
            </>
          ) : (
            <>
              Show all {items.length} {label} <ChevronDown size={16} aria-hidden />
            </>
          )}
        </button>
      )}
    </>
  );
}
