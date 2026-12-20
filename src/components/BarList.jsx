import React from 'react';
import { ChevronRight } from 'lucide-react';

// One layout for every ranked count in the app: the label on the left, the
// number in a fixed column on the right, and a thin bar underneath. Labels
// never wrap into the bars and numbers always line up, however long or short
// a bar is. With onSelect, each row is a button that drills into that item.

const pct = (v, max) => (max > 0 ? Math.max(2, (v / max) * 100) : 0);

function RowShell({ onSelect, selected, label, children }) {
  if (!onSelect) return <div className="space-y-1">{children}</div>;
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      title={`Show the requests behind “${label}”`}
      className={`group w-full text-left space-y-1 -mx-2 px-2 py-1 rounded-md transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring ${
        selected ? 'bg-accent' : 'hover:bg-muted/70'
      }`}
    >
      {children}
    </button>
  );
}

const Chevron = ({ show }) =>
  show ? <ChevronRight className="size-3.5 shrink-0 text-muted-foreground/0 group-hover:text-muted-foreground transition-colors" aria-hidden="true" /> : null;

export function BarList({ items, color = 'var(--chart-1)', ariaLabel, onSelect, selected }) {
  const max = Math.max(0, ...items.map((i) => i.value));
  return (
    <ul className="space-y-1.5" aria-label={ariaLabel}>
      {items.map((i) => (
        <li key={i.label}>
          <RowShell onSelect={onSelect && (() => onSelect(i))} selected={selected === i.label} label={i.label}>
            <div className="flex items-baseline justify-between gap-3 text-xs">
              <span className="truncate text-foreground/85" title={i.label}>{i.label}</span>
              <span className="shrink-0 flex items-center gap-1">
                <span className="w-8 text-right font-medium tabular-nums">{i.value}</span>
                <Chevron show={!!onSelect} />
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-muted overflow-hidden" aria-hidden="true">
              <div className="h-full rounded-full" style={{ width: `${pct(i.value, max)}%`, background: i.color || color }} />
            </div>
          </RowShell>
        </li>
      ))}
    </ul>
  );
}

// Two-part version: each row splits into two segments (for example cleared vs
// held back), with both counts in fixed columns and a legend above.
export function SplitBarList({ items, parts, ariaLabel, onSelect, selected }) {
  const max = Math.max(0, ...items.map((i) => parts.reduce((n, p) => n + (i[p.key] || 0), 0)));
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {parts.map((p) => (
          <span key={p.key} className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-[2px]" style={{ background: p.color }} aria-hidden="true" />
            {p.label}
          </span>
        ))}
      </div>
      <ul className="space-y-1.5" aria-label={ariaLabel}>
        {items.map((i) => (
          <li key={i.label}>
            <RowShell onSelect={onSelect && (() => onSelect(i))} selected={selected === i.label} label={i.label}>
              <div className="flex items-baseline justify-between gap-3 text-xs">
                <span className="truncate text-foreground/85" title={i.label}>{i.label}</span>
                <span className="shrink-0 flex items-center gap-3 tabular-nums">
                  {parts.map((p) => (
                    <span key={p.key} className="w-14 text-right">
                      <span className="font-medium">{i[p.key] || 0}</span>{' '}
                      <span className="text-muted-foreground">{p.short}</span>
                    </span>
                  ))}
                  <Chevron show={!!onSelect} />
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-muted overflow-hidden flex" aria-hidden="true">
                {parts.map((p) => (
                  <div key={p.key} className="h-full first:rounded-l-full last:rounded-r-full" style={{ width: `${max ? ((i[p.key] || 0) / max) * 100 : 0}%`, background: p.color }} />
                ))}
              </div>
            </RowShell>
          </li>
        ))}
      </ul>
    </div>
  );
}
