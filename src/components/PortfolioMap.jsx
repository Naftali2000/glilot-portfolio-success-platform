import React, { useLayoutEffect, useRef, useState } from 'react';
import { Orb } from './MatchMap';

// The portfolio as a constellation: Glilot+ in the middle, each portfolio
// company around it with how many executives are cleared and held back across
// its requests. Same numbers as the company split; click a company to filter
// the requests table.
export default function PortfolioMap({ companies, totalRequests, onSelect, selected }) {
  const wrap = useRef(null);
  const [W, setW] = useState(0);
  useLayoutEffect(() => {
    if (!wrap.current) return;
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)));
    ro.observe(wrap.current);
    setW(Math.round(wrap.current.getBoundingClientRect().width));
    return () => ro.disconnect();
  }, []);

  const wide = W >= 700;
  const max = Math.max(1, ...companies.map((c) => c.cleared + c.held));

  const Node = ({ c, style, className = '' }) => {
    const total = c.cleared + c.held;
    const size = 12 + Math.round((total / max) * 14);
    const on = selected === c.company;
    return (
      <button
        type="button"
        onClick={() => onSelect(c)}
        aria-pressed={on}
        title={`${c.company}: ${c.cleared} cleared to introduce, ${c.held} held back`}
        style={style}
        className={`pm-node group flex items-center gap-2 rounded-full pr-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring ${on ? 'pm-node-on' : ''} ${className}`}
      >
        <span
          className={`pm-dot shrink-0 rounded-full ${c.cleared > 0 ? 'pm-dot-lit' : 'pm-dot-dim'}`}
          style={{ width: size, height: size }}
          aria-hidden="true"
        />
        <span className="leading-tight min-w-0">
          <span className={`block truncate text-sm ${on ? 'font-semibold' : 'font-medium'} group-hover:underline underline-offset-2`}>{c.company}</span>
          <span className="block text-[11px] text-muted-foreground tabular-nums whitespace-nowrap">
            <span className="text-foreground/90">{c.cleared}</span> cleared · {c.held} held
          </span>
        </span>
      </button>
    );
  };

  // Ellipse around the centre for the wide layout.
  const H = 440;
  const cx = W / 2;
  const cy = H / 2;
  const rx = Math.min(W * 0.36, 470);
  const ry = 160;
  const pts = companies.map((c, i) => {
    const a = -Math.PI / 2 + ((i + 0.5) * 2 * Math.PI) / companies.length;
    return { c, x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a), right: Math.cos(a) >= -0.05 };
  });

  return (
    <div ref={wrap} className="relative w-full">
      {wide ? (
        <div className="relative" style={{ height: H }}>
          <svg className="absolute inset-0 overflow-visible pointer-events-none" width={W} height={H} aria-hidden="true">
            <defs>
              <radialGradient id="pm-fade" cx="50%" cy="50%" r="50%">
                <stop offset="0" stopColor="var(--brand)" stopOpacity="0.25" />
                <stop offset="1" stopColor="var(--brand)" stopOpacity="0" />
              </radialGradient>
            </defs>
            <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="none" stroke="var(--border)" strokeDasharray="2 5" />
            <ellipse cx={cx} cy={cy} rx={rx * 0.55} ry={ry * 0.55} fill="url(#pm-fade)" />
            {pts.map(({ c, x, y }) => {
              const on = selected === c.company;
              return (
                <line
                  key={c.company}
                  x1={cx}
                  y1={cy}
                  x2={x}
                  y2={y}
                  stroke={c.cleared > 0 ? 'var(--brand)' : 'var(--muted-foreground)'}
                  strokeOpacity={on ? 0.95 : c.cleared > 0 ? 0.45 : 0.18}
                  strokeWidth={on ? 1.8 : 0.6 + (c.cleared / max) * 2}
                  className={on ? 'map-line-on' : ''}
                />
              );
            })}
          </svg>
          <div className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-2" style={{ left: cx, top: cy }}>
            <Orb size={92} />
            <div className="absolute top-full mt-4 text-center w-44">
              <div className="text-sm font-semibold">Glilot+ portfolio</div>
              <div className="text-[11px] text-muted-foreground tabular-nums">{companies.length} companies · {totalRequests} requests</div>
            </div>
          </div>
          {pts.map(({ c, x, y, right }) => (
            <Node
              key={c.company}
              c={c}
              className={`absolute -translate-y-1/2 ${right ? '' : 'flex-row-reverse text-right pl-2 pr-0 -translate-x-full'}`}
              style={{ left: x + (right ? -8 : 8), top: y, maxWidth: right ? W - x : x }}
            />
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center gap-4">
            <Orb size={56} />
            <div>
              <div className="text-sm font-semibold">Glilot+ portfolio</div>
              <div className="text-[11px] text-muted-foreground tabular-nums">{companies.length} companies · {totalRequests} requests</div>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2.5 border-l border-border pl-3 ml-7">
            {companies.map((c) => <Node key={c.company} c={c} />)}
          </div>
        </div>
      )}
    </div>
  );
}
