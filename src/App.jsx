import React, { useState, useEffect, useCallback, useRef } from 'react';
import { LayoutDashboard, Send, Database, Sparkles, Layers } from 'lucide-react';
import { api } from './api';
import { useTheme } from './theme';
import { todayISO } from './engine/matchingEngine';
import TopNav from './components/TopNav';
import KpiStrip from './components/KpiStrip';
import Login from './components/Login';
import FounderPortal from './components/FounderPortal';
import InternalConsole from './components/InternalConsole';
import ObertTracker from './components/ObertTracker';
import DataLab from './components/DataLab';
import NetworkInsights from './components/NetworkInsights';
import ArchitectureTab from './components/ArchitectureTab';

export default function App() {
  const [theme, toggleTheme] = useTheme();
  const [user, setUser] = useState(undefined); // undefined = loading, null = signed out
  const [asOf, setAsOf] = useState(todayISO());
  const [internal, setInternal] = useState(null); // { state, signalStatus, storageMode, aiConfigured }
  const [founderView, setFounderView] = useState(null);
  const [error, setError] = useState('');
  const [internalTab, setInternalTab] = useState('triage');
  const [tokenStats, setTokenStats] = useState({ calls: 0, totalTokens: 0, estimatedPaidUsd: 0, lastModel: '' });

  useEffect(() => {
    api.session().then((d) => setUser(d.user)).catch(() => setUser(null));
  }, []);

  const refresh = useCallback(async () => {
    if (!user) return;
    try {
      if (user.role === 'internal') setInternal(await api.internalState());
      else setFounderView((await api.founderView(asOf)).view);
      setError('');
    } catch (err) {
      if (err.status === 401) setUser(null);
      setError(err.message);
    }
  }, [user, asOf]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // The page loads straight away with cached or rule-based note signals. If
  // the AI note reader is on and some notes are still unread, read them in the
  // background and reload once they are done.
  const [readingNotes, setReadingNotes] = useState(false);
  const lastPending = useRef(null);
  const status = internal?.signalStatus;
  useEffect(() => {
    if (!internal?.aiConfigured || !status || !status.pending || status.error || readingNotes) return;
    if (lastPending.current === status.pending) return; // no progress last time: stop
    lastPending.current = status.pending;
    setReadingNotes(true);
    api
      .internalAction('refreshSignals')
      .then(() => refresh())
      .catch(() => {})
      .finally(() => setReadingNotes(false));
  }, [internal?.aiConfigured, status, readingNotes, refresh]);

  // Run an internal mutation, then reload server state. Errors surface to the caller.
  const act = useCallback(
    async (action, payload) => {
      const out = await api.internalAction(action, { asOf, ...payload });
      await refresh();
      return out;
    },
    [asOf, refresh]
  );

  function handleTokenUsage(usage) {
    if (!usage) return;
    setTokenStats((prev) => ({
      calls: prev.calls + 1,
      totalTokens: prev.totalTokens + (usage.totalTokens || 0),
      estimatedPaidUsd: prev.estimatedPaidUsd + (usage.estimatedPaidUsd || 0),
      lastModel: usage.modelUsed || prev.lastModel
    }));
  }

  async function handleSignOut() {
    await api.logout();
    lastPending.current = null;
    setInternal(null);
    setFounderView(null);
    setUser(null);
  }

  if (user === undefined) return null;
  if (!user) return <Login onSignedIn={setUser} theme={theme} onToggleTheme={toggleTheme} />;

  const state = internal?.state;
  const INTERNAL_TABS = [
    { id: 'triage', label: 'Requests & matching', icon: LayoutDashboard, count: state?.portfolioRequests?.length, purpose: 'Pick a founder request, see who in the network we can introduce, and draft the outreach.' },
    { id: 'obert', label: 'Outreach queue', icon: Send, count: state?.obertQueue?.length || 0, purpose: 'Intros waiting for the relationship owner to approve, and the replies coming back from Obert.' },
    { id: 'insights', label: 'Catch-ups & signals', icon: Sparkles, purpose: 'Executives we promised to follow up with, intros to chase, and needs no portfolio company covers yet.' },
    { id: 'datalab', label: 'Data lab', icon: Database, purpose: 'Add a meeting note or upload the spreadsheet and watch the matches and holds update.' },
    { id: 'architecture', label: 'How it works', icon: Layers, purpose: 'How the AI and rules work together, who can see what, and what each AI call costs.' }
  ];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <TopNav
        theme={theme}
        onToggleTheme={toggleTheme}
        user={user}
        asOf={asOf}
        setAsOf={setAsOf}
        tokenStats={tokenStats}
        onSignOut={handleSignOut}
        onResetData={user.partner === 'Admin' ? async () => { await act('reset'); } : null}
        dataSourceLabel={state?.sourceFile || founderView?.company?.Name || ''}
        storageMode={internal?.storageMode}
        aiConfigured={internal?.aiConfigured}
      />

      <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 flex-1 space-y-5">
        {readingNotes && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-lg px-4 py-2">
            AI is reading {status?.pending} meeting notes in the background. Results use the rule-based reader until it finishes.
          </div>
        )}
        {!error && ((user.role === 'founder' && !founderView) || (user.role === 'internal' && !state)) && (
          <div aria-busy="true" aria-label="Loading portfolio data" className="space-y-4 animate-pulse">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              {[0, 1, 2, 3, 4].map((i) => <div key={i} className="h-[74px] rounded-xl bg-slate-200/70" />)}
            </div>
            <div className="h-11 rounded-xl bg-slate-200/70" />
            <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] gap-5">
              <div className="h-96 rounded-xl bg-slate-200/70" />
              <div className="h-96 rounded-xl bg-slate-200/70" />
            </div>
          </div>
        )}
        {error && <div className="bg-rose-50 border border-rose-200 text-rose-800 text-sm rounded-lg px-4 py-2">{error}</div>}

        {user.role === 'founder' ? (
          founderView && (
            <FounderPortal
              projectedView={founderView}
              onSubmitNewRequest={async (payload) => {
                const out = await api.founderAction('submitRequest', payload);
                await refresh();
                return out.request;
              }}
              onIntakeReview={(payload) => api.founderAction('intakeReview', payload)}
              onTokenUsage={handleTokenUsage}
            />
          )
        ) : (
          state && (
            <>
              <h1 className="sr-only">Value Creation console</h1>
              <KpiStrip state={state} user={user} asOf={asOf} onGo={setInternalTab} />
              <nav role="tablist" aria-label="Console sections" className="flex flex-wrap items-center gap-1 bg-white p-1 rounded-xl border border-slate-200 shadow-sm">
                {INTERNAL_TABS.map((t) => {
                  const Icon = t.icon;
                  const active = internalTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setInternalTab(t.id)}
                      className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition ${
                        active ? 'bg-glilot-navy text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                      }`}
                    >
                      <Icon className={`w-3.5 h-3.5 ${active ? 'text-emerald-400' : 'text-slate-400'}`} />
                      {t.label}
                      {t.count !== undefined && (
                        <span className={`ml-0.5 min-w-[1.25rem] px-1.5 py-px rounded-full text-[10px] tabular-nums ${active ? 'bg-white/15 text-white' : 'bg-slate-100 text-slate-600'}`}>
                          {t.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>

              <p className="text-sm text-slate-600 -mt-1 px-1">{INTERNAL_TABS.find((t) => t.id === internalTab)?.purpose}</p>

              {internalTab === 'triage' && (
                <InternalConsole
                  state={state}
                  user={user}
                  asOf={asOf}
                  onUpdateRequest={(requestId, patch) => act('updateRequest', { requestId, patch })}
                  onSubmitOutreach={async (payload) => {
                    const out = await act('submitOutreach', payload);
                    setInternalTab('obert');
                    return out;
                  }}
                  onTokenUsage={handleTokenUsage}
                />
              )}
              {internalTab === 'obert' && (
                <ObertTracker
                  obertQueue={state.obertQueue}
                  user={user}
                  onDecide={(obertId, decision) => act(decision, { obertId })}
                  onUpdateObertStatus={(obertId, status) => act('obertStatus', { obertId, status })}
                />
              )}
              {internalTab === 'datalab' && (
                <DataLab
                  state={state}
                  signalStatus={internal.signalStatus}
                  aiConfigured={internal.aiConfigured}
                  onAddMeetingNote={(note) => act('addNote', note)}
                  onReplaceDataset={(dataset) => act('replaceDataset', { dataset })}
                  onGoToTriage={() => setInternalTab('triage')}
                />
              )}
              {internalTab === 'insights' && <NetworkInsights state={state} asOf={asOf} />}
              {internalTab === 'architecture' && (
                <ArchitectureTab tokenStats={tokenStats} storageMode={internal.storageMode} aiConfigured={internal.aiConfigured} aiPaidTier={internal.aiPaidTier} />
              )}
            </>
          )
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white py-3 px-6 text-center text-[11px] text-slate-400">
        Glilot+ Portfolio Success Platform prototype · React, Vite, Tailwind, Vercel functions, Upstash Redis, Gemini API · Simulated Obert export (no real outreach is sent)
      </footer>
    </div>
  );
}
