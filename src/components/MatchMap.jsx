import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ShieldCheck, ShieldAlert } from 'lucide-react';
import StatusBadge, { requestStatusTone } from './StatusBadge';
import { holdName } from './guardrailNames';

// Visual map of one founder request: the request as an orb, branching to the
// people cleared to introduce and the people held back, then fanning out to
// each executive. Same data as the lists below it; clicking a name jumps there.

function useWidth(ref) {
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)));
    ro.observe(ref.current);
    setW(Math.round(ref.current.getBoundingClientRect().width));
    return () => ro.disconnect();
  }, [ref]);
  return w;
}

const curve = (x1, y1, x2, y2) => {
  const dx = Math.max(30, (x2 - x1) * 0.5);
  return `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
};

export function Orb({ size = 96, className = '' }) {
  return (
    <div className={`orb relative shrink-0 ${className}`} style={{ width: size, height: size }} aria-hidden="true">
      <svg className="orb-ring absolute -inset-[22%] w-[144%] h-[144%]" viewBox="0 0 100 100">
        <circle cx="50" cy="50" r="46" fill="none" stroke="currentColor" strokeWidth="0.6" strokeDasharray="1.2 2.6" />
        <circle cx="50" cy="50" r="40" fill="none" stroke="currentColor" strokeWidth="0.35" strokeDasharray="6 3 1 3" opacity="0.7" />
      </svg>
      <div className="orb-core absolute inset-0 rounded-full" />
    </div>
  );
}

function personLabel(m, kind) {
  if (kind === 'cleared') return { chip: String(m.score), title: `Fit score ${m.score}` };
  const g = m.guardrails.find((x) => x.severity === 'BLOCK');
  return { chip: g ? holdName(g) : 'Held back', title: g ? `${holdName(g)}: ${g.reason}` : 'Held back' };
}

export default function MatchMap({ match, onPickExec }) {
  const cleared = match.eligible;
  const held = match.blockedRelevant;
  const reqId = match.request['Request ID'];
  const [branch, setBranch] = useState(cleared.length ? 'cleared' : 'held');
  useEffect(() => setBranch(cleared.length ? 'cleared' : 'held'), [reqId, cleared.length]);

  const wrap = useRef(null);
  const W = useWidth(wrap);
  const people = branch === 'cleared' ? cleared : held;
  const branches = [
    { id: 'cleared', label: 'Cleared to introduce', count: cleared.length, icon: ShieldCheck },
    { id: 'held', label: 'Held back', count: held.length, icon: ShieldAlert }
  ];

  const header = (
    <div className="text-center space-y-0.5">
      <div className="text-[11px] font-mono text-muted-foreground">{reqId} · {match.request['Request Type']}</div>
      <div className="text-base font-semibold tracking-tight">{match.company.Name}</div>
    </div>
  );
  const footer = (
    <div className="flex flex-col items-center gap-1">
      <StatusBadge tone={requestStatusTone(match.request.Status)}>{match.request.Status}</StatusBadge>
      <span className="text-[11px] text-muted-foreground">Owner: {match.request.Owner}</span>
    </div>
  );

  const [hotPerson, setHotPerson] = useState(null);
  // Plain render calls (not nested components) so elements persist and the
  // hover transitions run. Hovering a branch card switches to it.
  const branchCard = (b, style, className = '') => {
    const Icon = b.icon;
    const on = branch === b.id;
    return (
      <button
        key={b.id}
        type="button"
        onClick={() => setBranch(b.id)}
        onMouseEnter={() => setBranch(b.id)}
        onFocus={() => setBranch(b.id)}
        aria-pressed={on}
        data-branch={b.id}
        style={style}
        className={`map-branch text-left rounded-xl border px-3.5 py-2.5 transition-all outline-none focus-visible:ring-2 focus-visible:ring-ring ${
          on ? 'map-branch-on border-brand/60 bg-accent' : 'border-border bg-card hover:bg-muted'
        } ${className}`}
      >
        <div className="flex items-center gap-2">
          <Icon className={`size-4 ${b.id === 'cleared' ? 'text-brand' : 'text-amber-600'}`} aria-hidden="true" />
          <span className="text-2xl font-light tabular-nums leading-none">{b.count}</span>
        </div>
        <div className="text-[11px] text-muted-foreground mt-1">{b.label}</div>
      </button>
    );
  };

  const personPill = (m, i, style, className = '') => {
    const { chip, title } = personLabel(m, branch);
    const id = m.executive['Executive ID'];
    return (
      <button
        key={`${branch}-${id}`}
        type="button"
        onClick={() => onPickExec(id)}
        onMouseEnter={() => setHotPerson(i)}
        onMouseLeave={() => setHotPerson((h) => (h === i ? null : h))}
        onFocus={() => setHotPerson(i)}
        onBlur={() => setHotPerson((h) => (h === i ? null : h))}
        title={`${m.executive.Name}, ${m.executive.Role} at ${m.executive.Company}. ${title}`}
        style={{ ...style, animationDelay: `${i * 45}ms` }}
        className={`map-person map-in group flex items-center gap-2 min-w-0 rounded-full pr-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring ${className}`}
      >
        <span className={`map-dot size-2.5 shrink-0 rounded-full ${branch === 'cleared' ? 'bg-brand' : 'bg-amber-500'}`} aria-hidden="true" />
        <span className="min-w-0 leading-tight">
          <span className="block truncate text-xs font-medium group-hover:underline underline-offset-2">{m.executive.Name}</span>
          <span className="block truncate text-[10px] text-muted-foreground">{m.executive.Role} · {m.executive.Company}</span>
        </span>
        <span className={`shrink-0 rounded-full border px-1.5 text-[10px] leading-4 tabular-nums ${branch === 'cleared' ? 'border-brand/40 text-foreground' : 'border-amber-500/40 text-foreground/85'}`}>
          {chip}
        </span>
      </button>
    );
  };

  const wide = W >= 620;
  // Geometry for the wide layout, in pixels of the map's own width.
  const rowH = 46;
  const H = Math.max(340, people.length * rowH + 60);
  const orbX = Math.min(130, W * 0.14);
  const orbY = H / 2;
  const orbR = 44;
  const cardX = Math.max(orbX + 110, W * 0.3);
  const cardW = 156;
  const cardH = 64;
  const branchY = { cleared: H / 2 - 52, held: H / 2 + 52 };
  const fanX = cardX + cardW + Math.max(60, W * 0.1);
  const bulge = Math.min(60, W * 0.06);
  const spots = people.map((_, i) => {
    const n = people.length;
    const y = n === 1 ? H / 2 : 30 + (i * (H - 60)) / (n - 1);
    const t = (y - H / 2) / (H / 2);
    return { x: fanX + bulge * (1 - t * t), y };
  });

  return (
    <section aria-label={`Map of ${reqId}: who we can introduce and who is held back`} className="map-panel glass-panel min-w-0 rounded-xl border border-border bg-card p-4">
      <div ref={wrap} className="relative w-full">
        {wide ? (
          <div className="relative" style={{ height: H }}>
            <svg className="absolute inset-0 overflow-visible pointer-events-none" width={W} height={H} aria-hidden="true">
              <defs>
                <linearGradient id="mm-lit" x1="0" x2="1">
                  <stop offset="0" stopColor="var(--brand)" stopOpacity="0.15" />
                  <stop offset="1" stopColor="var(--brand)" stopOpacity="0.9" />
                </linearGradient>
                <linearGradient id="mm-held" x1="0" x2="1">
                  <stop offset="0" stopColor="var(--chart-3)" stopOpacity="0.15" />
                  <stop offset="1" stopColor="var(--chart-3)" stopOpacity="0.9" />
                </linearGradient>
              </defs>
              {branches.map((b) => (
                <path
                  key={b.id}
                  d={curve(orbX + orbR, orbY, cardX, branchY[b.id])}
                  fill="none"
                  stroke={branch === b.id ? `url(#${b.id === 'cleared' ? 'mm-lit' : 'mm-held'})` : 'var(--border)'}
                  strokeWidth={branch === b.id ? 1.6 : 1}
                  className={branch === b.id ? 'map-line-on' : ''}
                />
              ))}
              {spots.map((p, i) => (
                <path
                  key={`${branch}-${i}`}
                  d={curve(cardX + cardW, branchY[branch], p.x, p.y)}
                  pathLength="1"
                  fill="none"
                  stroke={`url(#${branch === 'cleared' ? 'mm-lit' : 'mm-held'})`}
                  strokeWidth={hotPerson === i ? 2.2 : 1}
                  opacity={hotPerson === null ? 0.75 : hotPerson === i ? 1 : 0.25}
                  className={`map-draw ${hotPerson === i ? 'map-line-on' : ''}`}
                  style={{ animationDelay: `${i * 45}ms` }}
                />
              ))}
            </svg>

            <div className="absolute flex flex-col items-center gap-3 -translate-x-1/2 -translate-y-1/2" style={{ left: orbX, top: orbY }}>
              <div className="absolute bottom-full mb-3 w-48">{header}</div>
              <Orb size={orbR * 2} className={hotPerson !== null ? 'orb-hot' : ''} />
              <div className="absolute top-full mt-3 w-40">{footer}</div>
            </div>

            {branches.map((b) => branchCard(b, { left: cardX, top: branchY[b.id] - cardH / 2, width: cardW, height: cardH }, 'absolute'))}

            {people.length === 0 ? (
              <p className="absolute text-xs text-muted-foreground -translate-y-1/2" style={{ left: fanX, top: H / 2, right: 0 }}>
                {branch === 'cleared' ? 'No one is cleared for this request right now.' : 'No one relevant is held back.'}
              </p>
            ) : (
              people.map((m, i) =>
                <div key={`${branch}-${m.executive['Executive ID']}`} className="absolute -translate-y-1/2 -translate-x-[5px]" style={{ left: spots[i].x, top: spots[i].y, maxWidth: W - spots[i].x }}>
                  {personPill(m, i, {}, 'max-w-full')}
                </div>
              )
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-col items-center gap-3 pt-2">
              {header}
              <Orb size={72} />
              {footer}
            </div>
            <div className="grid grid-cols-2 gap-2">
              {branches.map((b) => branchCard(b))}
            </div>
            <div className="space-y-2.5 border-l border-border pl-3 ml-1">
              {people.length === 0 ? (
                <p className="text-xs text-muted-foreground">{branch === 'cleared' ? 'No one is cleared for this request right now.' : 'No one relevant is held back.'}</p>
              ) : (
                people.map((m, i) => personPill(m, i, {}, 'w-full -ml-[17px]'))
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
