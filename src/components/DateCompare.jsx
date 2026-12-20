import React, { useMemo } from 'react';
import { ArrowRight } from 'lucide-react';
import { compareDates } from '../engine/compareDates';

const fmt = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

function Delta({ label, pair, goodWhenUp }) {
  const [a, b] = pair;
  const diff = b - a;
  const tone = diff === 0 ? 'text-muted-foreground' : (diff > 0) === goodWhenUp ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300';
  return (
    <div className="min-w-0">
      <div className="text-xs text-muted-foreground truncate">{label}</div>
      <div className="flex items-baseline gap-1.5 mt-1 tabular-nums">
        <span className="text-lg font-semibold text-muted-foreground">{a}</span>
        <ArrowRight className="size-3.5 text-muted-foreground self-center" aria-hidden="true" />
        <span className="text-lg font-semibold">{b}</span>
        <span className={`text-xs ${tone}`}>{diff === 0 ? 'no change' : `${diff > 0 ? '+' : ''}${diff}`}</span>
      </div>
    </div>
  );
}

function ChangeList({ title, hint, items, empty, render }) {
  return (
    <div className="min-w-0">
      <h3 className="text-sm font-semibold flex items-baseline gap-2">
        {title} <span className="text-xs font-normal text-muted-foreground tabular-nums">{items.length}</span>
      </h3>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      {items.length === 0 ? (
        <p className="text-xs text-muted-foreground py-2">{empty}</p>
      ) : (
        <ul className="divide-y mt-1">
          {items.slice(0, 8).map((it, i) => (
            <li key={i} className="py-1.5 text-xs">{render(it)}</li>
          ))}
          {items.length > 8 && <li className="py-1.5 text-xs text-muted-foreground">and {items.length - 8} more</li>}
        </ul>
      )}
    </div>
  );
}

// Shown on the Overview when a To date is set in the top bar: what changes
// between the From date and the To date.
export default function DateCompare({ state, asOf, compareTo }) {
  const c = useMemo(() => (compareTo ? compareDates(state, asOf, compareTo) : null), [state, asOf, compareTo]);
  if (!c) return null;
  const who = (e) => <><span className="font-medium">{e.Name}</span> <span className="text-muted-foreground">({e['Executive ID']}, {e.Company})</span></>;

  return (
    <section aria-label="What changes between the two dates" className="border-t pt-4 space-y-5">
      <div>
        <h2 className="text-sm font-semibold">What changes from {fmt(c.from)} to {fmt(c.to)}</h2>
        <p className="text-xs text-muted-foreground">Same data, judged on the From and To dates in the top bar. Holds end, promises come due and pending intros go stale on their own.</p>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Delta label="People cleared, all requests" pair={c.totals.cleared} goodWhenUp />
        <Delta label="Active holds" pair={c.totals.holds} goodWhenUp={false} />
        <Delta label="Overdue follow-ups" pair={c.totals.overdue} goodWhenUp={false} />
        <Delta label="Intros to chase" pair={c.totals.stale} goodWhenUp={false} />
      </div>
      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-x-10 gap-y-6">
        <ChangeList
          title="Holds that end"
          hint="Available again by the To date."
          items={c.holdsEnding}
          empty="No holds end between these dates."
          render={(h) => <>{who(h.executive)} <span className="text-muted-foreground">· {String(h.reason).replace(/_/g, ' ')}{h.until ? `, until ${h.until}` : ''}</span></>}
        />
        <ChangeList
          title="Newly cleared to introduce"
          items={c.newlyCleared}
          empty="Nobody new becomes eligible."
          render={(x) => <><span className="font-mono text-muted-foreground">{x.request['Request ID']}</span> {x.company?.Name} <ArrowRight className="inline size-3 text-muted-foreground" aria-hidden="true" /> {who(x.executive)}</>}
        />
        <ChangeList
          title="No longer cleared"
          items={c.noLongerCleared}
          empty="Nobody drops out."
          render={(x) => <><span className="font-mono text-muted-foreground">{x.request['Request ID']}</span> {x.company?.Name} <ArrowRight className="inline size-3 text-muted-foreground" aria-hidden="true" /> {who(x.executive)}</>}
        />
        <ChangeList
          title="Follow-ups that become overdue"
          hint="Promised catch-ups whose month will have passed."
          items={c.becomeOverdue}
          empty="No promises fall due."
          render={(f) => <>{who(f.executive)} <span className="text-muted-foreground">· due {f.followUpBy.slice(0, 7)} · {f.executive['Relationship Owner']}</span></>}
        />
        <ChangeList
          title="Intros that go stale"
          hint="Pending for more than 30 days: chase, don't repeat."
          items={c.becomeStale}
          empty="No pending intros cross 30 days."
          render={(s) => <>{who(s.executive)} <ArrowRight className="inline size-3 text-muted-foreground" aria-hidden="true" /> {s.company?.Name}</>}
        />
      </div>
    </section>
  );
}
