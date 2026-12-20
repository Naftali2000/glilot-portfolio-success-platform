import React from 'react';

// One layout for every ranked count in the app: the label on the left, the
// number in a fixed column on the right, and a thin bar underneath. Labels
// never wrap into the bars and numbers always line up, however long or short
// a bar is.

const pct = (v, max) => (max > 0 ? Math.max(2, (v / max) * 100) : 0);

export function BarList({ items, color = 'var(--chart-1)', ariaLabel }) {
  const max = Math.max(0, ...items.map((i) => i.value));
  return (
    <ul className="space-y-2.5" aria-label={ariaLabel}>
      {items.map((i) => (
        <li key={i.label} className="space-y-1">
          <div className="flex items-baseline justify-between gap-3 text-xs">
            <span className="truncate text-foreground/85" title={i.label}>{i.label}</span>
            <span className="shrink-0 w-8 text-right font-medium tabular-nums">{i.value}</span>
          </div>
          <div className="h-1.5 rounded-full bg-muted overflow-hidden" aria-hidden="true">
            <div className="h-full rounded-full" style={{ width: `${pct(i.value, max)}%`, background: i.color || color }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

// Two-part version: each row splits into two segments (for example cleared vs
// held back), with both counts in fixed columns and a legend above.
export function SplitBarList({ items, parts, ariaLabel }) {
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
      <ul className="space-y-2.5" aria-label={ariaLabel}>
        {items.map((i) => (
          <li key={i.label} className="space-y-1">
            <div className="flex items-baseline justify-between gap-3 text-xs">
              <span className="truncate text-foreground/85" title={i.label}>{i.label}</span>
              <span className="shrink-0 flex gap-3 tabular-nums">
                {parts.map((p) => (
                  <span key={p.key} className="w-14 text-right">
                    <span className="font-medium">{i[p.key] || 0}</span>{' '}
                    <span className="text-muted-foreground">{p.short}</span>
                  </span>
                ))}
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-muted overflow-hidden flex" aria-hidden="true">
              {parts.map((p) => (
                <div key={p.key} className="h-full first:rounded-l-full last:rounded-r-full" style={{ width: `${max ? ((i[p.key] || 0) / max) * 100 : 0}%`, background: p.color }} />
              ))}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
