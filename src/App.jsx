import React, { useState, useEffect, useCallback } from 'react';
import { LayoutDashboard, Send, Database, Sparkles, Layers } from 'lucide-react';
import { api } from './api';
import { todayISO } from './engine/matchingEngine';
import TopNav from './components/TopNav';
import Login from './components/Login';
import FounderPortal from './components/FounderPortal';
import InternalConsole from './components/InternalConsole';
import ObertTracker from './components/ObertTracker';
import DataLab from './components/DataLab';
import NetworkInsights from './components/NetworkInsights';
import ArchitectureTab from './components/ArchitectureTab';

export default function App() {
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
    setInternal(null);
    setFounderView(null);
    setUser(null);
  }

  if (user === undefined) return null;
  if (!user) return <Login onSignedIn={setUser} />;

  const state = internal?.state;
  const INTERNAL_TABS = [
    { id: 'triage', label: 'Request Triage & AI Matching', icon: LayoutDashboard },
    { id: 'obert', label: `Obert Queue (${state?.obertQueue?.length || 0})`, icon: Send },
    { id: 'datalab', label: 'Live Data Lab (.xlsx / Notes)', icon: Database },
    { id: 'insights', label: 'Network & Catch-Up Signals', icon: Sparkles },
    { id: 'architecture', label: 'Architecture, Cost & Access', icon: Layers }
  ];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <TopNav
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
              <nav className="flex flex-wrap items-center gap-1.5 bg-white p-1.5 rounded-xl border border-slate-200 shadow-sm">
                {INTERNAL_TABS.map((t) => {
                  const Icon = t.icon;
                  const active = internalTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setInternalTab(t.id)}
                      className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition ${
                        active ? 'bg-glilot-navy text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                      }`}
                    >
                      <Icon className={`w-3.5 h-3.5 ${active ? 'text-emerald-400' : 'text-slate-400'}`} />
                      {t.label}
                    </button>
                  );
                })}
              </nav>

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
